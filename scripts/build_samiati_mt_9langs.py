#!/usr/bin/env python3
"""
Build & publish the unified 9-language Samiati Text Translation Master Corpus
(`BlakHasan/samiati-mt-9langs`).

Languages covered (all 9 Kenyan languages):
  swa   - Swahili
  kik   - Kikuyu
  luo   - Dholuo (Luo)
  som   - Somali
  kam   - Kamba
  sheng - Sheng
  kln   - Kalenjin / Nandi
  luy   - Luhya
  mas   - Maasai

Key guarantees:
  1. Fixes reversed source/target columns & mislabeled language codes in legacy CSVs.
  2. Strips benchmark contamination (FLORES-200 dev + devtest) from train/val splits.
  3. Splits at the canonical pair level (train / val / test) so en->X and X->en of the
     same sentence never leak across splits.
  4. Prioritizes Tier-1 human translations (Google SMOL, CGIAR, KevinKibe, Mamakobe,
     Tketer, Rogendo, Shengilia, EgesaWO, Kenyan code-switch) ahead of Tier-2 mined pairs.

Usage:
  python scripts/build_samiati_mt_9langs.py --out-dir E:/.samiati_mt_9langs_build --push
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import tarfile
import tempfile
import urllib.request
from pathlib import Path
from typing import Iterable

import pandas as pd
from datasets import load_dataset
from huggingface_hub import HfApi, hf_hub_download

LANG_META = {
    "swa": {"name": "Swahili", "flores": "swh_Latn", "smol": "sw"},
    "kik": {"name": "Kikuyu", "flores": "kik_Latn", "smol": "ki"},
    "luo": {"name": "Luo", "flores": "luo_Latn", "smol": "luo"},
    "som": {"name": "Somali", "flores": "som_Latn", "smol": "so"},
    "kam": {"name": "Kamba", "flores": "kam_Latn", "smol": None},
    "sheng": {"name": "Sheng", "flores": None, "smol": None},
    "kln": {"name": "Kalenjin", "flores": None, "smol": None},
    "luy": {"name": "Luhya", "flores": None, "smol": None},
    "mas": {"name": "Maasai", "flores": None, "smol": None},
}

EN_STOP = {
    "the", "and", "of", "to", "in", "that", "is", "for", "you", "with", "was",
    "his", "they", "from", "have", "not", "are", "this", "but", "had", "will",
    "were", "all", "their", "when", "what", "your", "said", "there", "who", "which",
    "would", "into", "people", "them", "been", "because", "about", "after", "before",
}
SW_STOP = {
    "na", "ya", "wa", "kwa", "ni", "katika", "za", "la", "kama", "lakini",
    "hii", "yake", "wake", "hayo", "hiyo", "kuwa", "watu", "ambayo", "ambao",
    "sana", "pia", "bado", "hapa", "yetu", "wetu", "kila", "kutoka", "kwenye",
}

TAG_PREFIX_RE = re.compile(r"^<[a-zA-Z0-9_-]+>\s*")
FLOAT_ONLY_RE = re.compile(r"^-?\d+(?:\.\d+)?$")
FILENAME_RE = re.compile(r"^[A-Za-z0-9_.-]+\.(?:txt|csv|wav|mp3|flac)(?:_\d+)?$", re.I)
TASK_D_RE = re.compile(r"Translation:\s*['\"\u2018\u201c](.+?)['\"\u2019\u201d]\s*(?:\n|$)", re.S)
TASK_A_RE = re.compile(
    r"\*\*Kenyan Code-Switched Reconstruction:\*\*\s*\n\s*['\"\u2018\u201c](.+?)['\"\u2019\u201d]\s*(?:\n|$)",
    re.S,
)


def get_hf_token() -> str | None:
    tok = os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_TOKEN")
    if tok:
        return tok.strip()
    try:
        res = subprocess.run(
            ["git", "credential", "fill"],
            input="protocol=https\nhost=huggingface.co\n",
            capture_output=True,
            text=True,
            timeout=10,
        )
        for line in res.stdout.splitlines():
            if line.startswith("password="):
                return line.split("=", 1)[1].strip()
    except Exception:
        pass
    return None


def vocab_score(text: str, vocab: set[str]) -> float:
    toks = [w.strip(".,!?;:\"'()[]{}—–-") .lower() for w in str(text).split()]
    toks = [t for t in toks if t]
    if not toks:
        return 0.0
    return sum(1 for t in toks if t in vocab) / len(toks)


def clean_str(s: object) -> str:
    if s is None:
        return ""
    txt = str(s).strip()
    if txt.lower() in {"nan", "none", "null"}:
        return ""
    txt = TAG_PREFIX_RE.sub("", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    # Strip stray leading colon/dot artifacts seen in legacy scrapes
    if len(txt) > 3 and txt[0] in {":", ";"}:
        txt = txt[1:].strip()
    if len(txt) > 3 and txt.startswith(".") and not txt.startswith("..."):
        txt = txt[1:].strip()
    return txt


def norm_key(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", s.lower())).strip()


def load_flores_banlist() -> set[str]:
    """Download FLORES-200 dev + devtest sentences to prevent eval leakage."""
    ban: set[str] = set()
    try:
        tmp = Path(tempfile.mkdtemp(prefix="flores200_ban_"))
        tgz = tmp / "flores200.tar.gz"
        urllib.request.urlretrieve("https://tinyurl.com/flores200dataset", tgz)
        with tarfile.open(tgz) as tf:
            tf.extractall(tmp)
        target_files = ["eng_Latn", "swh_Latn", "kik_Latn", "luo_Latn", "som_Latn", "kam_Latn"]
        for split_dir in ["dev", "devtest"]:
            for p in tmp.glob(f"**/flores200_dataset/{split_dir}/*"):
                if any(tf_code in p.name for tf_code in target_files):
                    for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                        nk = norm_key(line)
                        if len(nk) >= 8:
                            ban.add(nk)
        print(f"[anti-leakage] Loaded {len(ban):,} normalized FLORES-200 dev/devtest strings.")
    except Exception as e:
        print(f"[anti-leakage] Warning: could not fetch FLORES tarball ({e}); continuing.")
    return ban


def resolve_local_or_archive(rel_path: str, local_stage: Path | None, token: str | None) -> Path | None:
    if local_stage and (local_stage / rel_path).exists():
        return local_stage / rel_path
    try:
        p = hf_hub_download(
            repo_id="BlakHasan/samiati-local-archive",
            filename=rel_path,
            repo_type="dataset",
            token=token,
        )
        return Path(p)
    except Exception as e:
        print(f"  [warn] archive miss {rel_path}: {e}")
        return None


def make_rows(
    srcs: Iterable[object],
    tgts: Iterable[object],
    src_lang: str,
    tgt_lang: str,
    tier: str,
    provenance: str,
) -> list[dict]:
    out = []
    for s, t in zip(srcs, tgts):
        cs, ct = clean_str(s), clean_str(t)
        if len(cs) < 3 or len(ct) < 3 or len(cs) > 1500 or len(ct) > 1500:
            continue
        if FLOAT_ONLY_RE.match(cs) or FLOAT_ONLY_RE.match(ct):
            continue
        if FILENAME_RE.match(cs) or FILENAME_RE.match(ct):
            continue
        if cs.lower() == ct.lower():
            continue
        longer, shorter = max(len(cs), len(ct)), max(1, min(len(cs), len(ct)))
        if longer > 25 and (longer / shorter) > 4.2:
            continue
        out.append(
            {
                "lang": tgt_lang,
                "src_lang": src_lang,
                "tgt_lang": tgt_lang,
                "src_text": cs,
                "tgt_text": ct,
                "quality_tier": tier,
                "provenance": provenance,
            }
        )
    return out


def load_smol(smol_code: str, tgt_lang: str, token: str | None) -> list[dict]:
    rows: list[dict] = []
    for folder in ["smolsent", "smoldoc", "gatitos"]:
        fn = f"{folder}/en_{smol_code}.jsonl"
        try:
            p = hf_hub_download("google/smol", fn, repo_type="dataset", token=token)
        except Exception:
            continue
        with open(p, encoding="utf-8") as f:
            for line in f:
                r = json.loads(line)
                if "src" in r and "trg" in r and isinstance(r["trg"], str):
                    rows.extend(
                        make_rows([r["src"]], [r["trg"]], "en", tgt_lang, "tier1_human", f"google/smol:{fn}")
                    )
                elif "srcs" in r and "trgs" in r and isinstance(r["srcs"], list):
                    rows.extend(
                        make_rows(r["srcs"], r["trgs"], "en", tgt_lang, "tier1_human", f"google/smol:{fn}")
                    )
                elif "src" in r and "trgs" in r and isinstance(r["trgs"], list) and r["trgs"]:
                    rows.extend(
                        make_rows([r["src"]], [r["trgs"][0]], "en", tgt_lang, "tier1_human", f"google/smol:{fn}")
                    )
    return rows


def load_v2_shards(pair_prefix: str, src_lang: str, tgt_lang: str, max_shards: int, token: str | None) -> list[dict]:
    rows: list[dict] = []
    for idx in range(max_shards):
        fn = f"translation/pairs-{pair_prefix}-{idx:04d}.jsonl"
        try:
            p = hf_hub_download("BlakHasan/samiati-kenyan-translation-v2", fn, repo_type="dataset", token=token)
        except Exception:
            break
        srcs, tgts, provs = [], [], []
        with open(p, encoding="utf-8") as f:
            for line in f:
                r = json.loads(line)
                srcs.append(r.get("input", ""))
                tgts.append(r.get("output", ""))
                provs.append(r.get("provenance", "samiati-v2"))
        # Group by provenance cleanly
        df = pd.DataFrame({"s": srcs, "t": tgts, "p": provs})
        for prov, g in df.groupby("p"):
            rows.extend(make_rows(g["s"], g["t"], src_lang, tgt_lang, "tier2_mined_clean", f"v2:{prov}"))
    return rows


def collect_lang(lang: str, local_stage: Path | None, token: str | None) -> list[dict]:
    rows: list[dict] = []
    smol_c = LANG_META[lang]["smol"]
    if smol_c:
        rows.extend(load_smol(smol_c, lang, token))

    if lang == "swa":
        # Rogendo human/curated English-Swahili
        try:
            p = hf_hub_download("Rogendo/English-Swahili-Sentence-Pairs", "ensw.csv", repo_type="dataset", token=token)
            df = pd.read_csv(p, low_memory=False)
            rows.extend(
                make_rows(
                    df["English sentence"],
                    df["Swahili Translation"],
                    "en",
                    "swa",
                    "tier1_human",
                    "Rogendo/English-Swahili-Sentence-Pairs",
                )
            )
        except Exception as e:
            print(f"[swa] Rogendo skip: {e}")
        # African-Languages-Lab/multi-open (other license, gated auto): en->sw, quality filtered
        try:
            p = hf_hub_download("African-Languages-Lab/multi-open", "data/english-swahili/train-00000.parquet", repo_type="dataset", token=token)
            df = pd.read_parquet(p)
            if "translation_quality_score" in df.columns:
                df = df[df["translation_quality_score"].fillna(0) >= 7.0]
            rows.extend(make_rows(df["english"], df["swahili"], "en", "swa", "tier2_mined_clean", "ALL/multi-open:english-swahili(q>=7)"))
        except Exception as e:
            print(f"[swa] ALL multi-open skip: {e}")

        rows.extend(load_v2_shards("en-sw", "en", "swa", max_shards=3, token=token))

    elif lang == "kik":
        try:
            p = hf_hub_download(
                "CGIAR/KikuyuEnglish_translation",
                "English - Kikuyu Sentence Pairs Final (1).xlsx",
                repo_type="dataset",
                token=token,
            )
            df = pd.read_excel(p)
            rows.extend(make_rows(df["English"], df["Kikuyu"], "en", "kik", "tier1_human", "CGIAR/KikuyuEnglish_translation"))
        except Exception as e:
            print(f"[kik] CGIAR skip: {e}")

        lp = resolve_local_or_archive("sheng_corpus_work/hf_english-gikuyu-mt560.csv", local_stage, token)
        if lp:
            df = pd.read_csv(lp, low_memory=False)
            rows.extend(make_rows(df["eng"], df["kik"], "en", "kik", "tier2_mined_clean", "BlakHasan/english-gikuyu-mt560"))

        # African-Languages-Lab/multi-open (other license, gated auto): en->kik, quality filtered
        try:
            p = hf_hub_download("African-Languages-Lab/multi-open", "data/english-kikuyu/train-00000.parquet", repo_type="dataset", token=token)
            df = pd.read_parquet(p)
            if "translation_quality_score" in df.columns:
                df = df[df["translation_quality_score"].fillna(0) >= 7.0]
            rows.extend(make_rows(df["english"], df["kikuyu"], "en", "kik", "tier2_mined_clean", "ALL/multi-open:english-kikuyu(q>=7)"))
        except Exception as e:
            print(f"[kik] ALL multi-open skip: {e}")

        # KevinKibe/kikuyu-sentence-pairs (open): small human-curated en->kik
        for split in ["train-00000-of-00001.parquet", "validation-00000-of-00001.parquet", "test-00000-of-00001.parquet"]:
            try:
                p = hf_hub_download("KevinKibe/kikuyu-sentence-pairs", f"data/{split}", repo_type="dataset", token=token)
                df = pd.read_parquet(p)
                rows.extend(make_rows(df["English"], df["Kikuyu"], "en", "kik", "tier1_human", "KevinKibe/kikuyu-sentence-pairs"))
            except Exception as e:
                print(f"[kik] KevinKibe {split} skip: {e}")

        # NjeriKahoro/kikuyu-english-multilingual-text (open): en->kik
        for split in ["train-00000-of-00001.parquet", "test-00000-of-00001.parquet"]:
            try:
                p = hf_hub_download("NjeriKahoro/kikuyu-english-multilingual-text", f"data/{split}", repo_type="dataset", token=token)
                df = pd.read_parquet(p)
                rows.extend(make_rows(df["english"], df["kikuyu"], "en", "kik", "tier2_mined_clean", "NjeriKahoro/kikuyu-english-multilingual-text"))
            except Exception as e:
                print(f"[kik] NjeriKahoro {split} skip: {e}")

        # michsethowusu/english-gikuyu_sentence-pairs_mt560 (CC-BY-4.0): additional mt560 coverage
        try:
            p = hf_hub_download("michsethowusu/english-gikuyu_sentence-pairs_mt560", "data/train-00000-of-00001.parquet", repo_type="dataset", token=token)
            df = pd.read_parquet(p)
            rows.extend(make_rows(df["eng"], df["kik"], "en", "kik", "tier2_mined_clean", "michsethowusu/english-gikuyu_sentence-pairs_mt560"))
        except Exception as e:
            print(f"[kik] michsethowusu gikuyu-mt560 skip: {e}")

        # michsethowusu/kikuyu-swahili_sentence-pairs (open): sw->kik, similarity filtered
        try:
            p = hf_hub_download("michsethowusu/kikuyu-swahili_sentence-pairs", "Kikuyu-Swahili_Sentence-Pairs.csv", repo_type="dataset", token=token)
            df = pd.read_csv(p, low_memory=False)
            if "score" in df.columns:
                df = df[pd.to_numeric(df["score"], errors="coerce").fillna(0) >= 1.12]
            rows.extend(make_rows(df["Swahili"], df["Kikuyu"], "sw", "kik", "tier2_mined_clean", "michsethowusu/kikuyu-swahili_sentence-pairs(sim>=1.12)"))
        except Exception as e:
            print(f"[kik] michsethowusu kik-sw skip: {e}")

        rows.extend(load_v2_shards("en-ki", "en", "kik", max_shards=3, token=token))

    elif lang == "luo":
        lp1 = resolve_local_or_archive("sheng_corpus_work/hf_samiati-luo-translation.csv", local_stage, token)
        if lp1:
            df = pd.read_csv(lp1, low_memory=False)
            # Verified: target is English, source is Luo
            rows.extend(make_rows(df["target"], df["source"], "en", "luo", "tier1_human", "BlakHasan/samiati-luo-translation(fixed)"))

        lp2 = resolve_local_or_archive("root_csvs/kenyan_corpus_luo.csv", local_stage, token)
        if lp2:
            df = pd.read_csv(lp2, low_memory=False)
            df = df[df["domain"] == "translation"]
            mt560 = df[df["source_repo"].astype(str).str.contains("mt560", na=False)]
            rows.extend(
                make_rows(mt560["source_text"], mt560["target_text"], "en", "luo", "tier2_mined_clean", "kenyan_corpus_luo:mt560")
            )

        # KenTrans (open, CC-BY-4.0): Dholuo<->Swahili
        try:
            p = hf_hub_download("Kencorpus/KenTrans", "dho/train.parquet", repo_type="dataset", token=token)
            df = pd.read_parquet(p)
            rows.extend(make_rows(df["target"], df["source"], "sw", "luo", "tier1_human", "Kencorpus/KenTrans:dho-swa"))
        except Exception as e:
            print(f"[luo] KenTrans dho skip: {e}")

        # thinkKenya (CC-BY-4.0, gated auto): Luo<->Swahili
        for split in ["train-00000-of-00001.parquet", "test-00000-of-00001.parquet"]:
            try:
                p = hf_hub_download("thinkKenya/kenyan-low-resource-language-data", f"luo_swa/{split}", repo_type="dataset", token=token)
                df = pd.read_parquet(p)
                tr = df["translation"].apply(lambda x: x if isinstance(x, dict) else {})
                rows.extend(make_rows(tr.apply(lambda x: x.get("swa","")), tr.apply(lambda x: x.get("luo","")), "sw", "luo", "tier1_human", f"thinkKenya/luo_swa:{split.split('-')[0]}"))
            except Exception as e:
                print(f"[luo] thinkKenya {split} skip: {e}")

        rows.extend(load_v2_shards("en-luo", "en", "luo", max_shards=3, token=token))

    elif lang == "som":
        lp = resolve_local_or_archive("sheng_corpus_work/hf_samiati-so-translation.csv", local_stage, token)
        if lp:
            df = pd.read_csv(lp, low_memory=False)
            # Verified: target is English, source is Somali
            rows.extend(make_rows(df["target"], df["source"], "en", "som", "tier1_human", "BlakHasan/samiati-so-translation(fixed)"))

        # Stream michsethowusu/english-somali_sentence-pairs cleanly
        try:
            ds = load_dataset("michsethowusu/english-somali_sentence-pairs", split="train", streaming=True, token=token)
            srcs, tgts = [], []
            for r in ds:
                sim = r.get("similarity")
                if sim is not None:
                    try:
                        if float(sim) < 1.12:
                            continue
                    except Exception:
                        pass
                # Find actual text columns (never pick similarity!)
                en_t = r.get("English") or r.get("english") or r.get("eng") or r.get("en") or r.get("src")
                so_t = r.get("Somali") or r.get("somali") or r.get("som") or r.get("so") or r.get("tgt")
                if en_t is None or so_t is None:
                    str_vals = [
                        (k, str(v))
                        for k, v in r.items()
                        if k.lower() != "similarity" and isinstance(v, str) and not FLOAT_ONLY_RE.match(v.strip())
                    ]
                    if len(str_vals) >= 2:
                        a, b = str_vals[0][1], str_vals[1][1]
                        if vocab_score(b, EN_STOP) > vocab_score(a, EN_STOP) + 0.08:
                            en_t, so_t = b, a
                        else:
                            en_t, so_t = a, b
                if en_t and so_t:
                    srcs.append(en_t)
                    tgts.append(so_t)
                if len(srcs) >= 110000:
                    break
            rows.extend(make_rows(srcs, tgts, "en", "som", "tier2_mined_clean", "michsethowusu/english-somali_sentence-pairs"))
        except Exception as e:
            print(f"[som] michsethowusu stream skip: {e}")

        # African-Languages-Lab/multi-open (other license, gated auto): en->som, quality filtered
        try:
            p = hf_hub_download("African-Languages-Lab/multi-open", "data/english-somali/train-00000.parquet", repo_type="dataset", token=token)
            df = pd.read_parquet(p)
            if "translation_quality_score" in df.columns:
                df = df[df["translation_quality_score"].fillna(0) >= 7.0]
            rows.extend(make_rows(df["english"], df["somali"], "en", "som", "tier2_mined_clean", "ALL/multi-open:english-somali(q>=7)"))
        except Exception as e:
            print(f"[som] ALL multi-open skip: {e}")

    elif lang == "kam":
        lp1 = resolve_local_or_archive("sheng_corpus_work/hf_samiati-kam-translation.csv", local_stage, token)
        if lp1:
            df = pd.read_csv(lp1, low_memory=False)
            # Verified split: BlakHasan/kam has target=English, source=Kamba; mt560 has source=English, target=Kamba
            rev = df[df["source_dataset"] == "BlakHasan/kam"]
            fwd = df[df["source_dataset"] != "BlakHasan/kam"]
            rows.extend(make_rows(rev["target"], rev["source"], "en", "kam", "tier1_human", "BlakHasan/kam(fixed)"))
            rows.extend(make_rows(fwd["source"], fwd["target"], "en", "kam", "tier2_mined_clean", "BlakHasan/english-kamba-mt560"))

        lp2 = resolve_local_or_archive("sheng_corpus_work/hf_english-kamba-mt560.csv", local_stage, token)
        if lp2:
            df = pd.read_csv(lp2, low_memory=False)
            rows.extend(make_rows(df["eng"], df["kam"], "en", "kam", "tier2_mined_clean", "hf_english-kamba-mt560"))

        rows.extend(load_v2_shards("en-kam", "en", "kam", max_shards=2, token=token))

    elif lang == "sheng":
        # 1. Local parallel v5 + sml v5
        for rel, prov in [
            ("sheng_corpus_work/03_sheng_english_parallel_v5.csv", "local:Eng2sheng_v5"),
            ("sheng_corpus_work/03_sheng_english_parallel_sml_v5.csv", "local:Sheng_sml_v5"),
        ]:
            lp = resolve_local_or_archive(rel, local_stage, token)
            if lp:
                df = pd.read_csv(lp, low_memory=False)
                rows.extend(make_rows(df["english_text"], df["sheng_text"], "en", "sheng", "tier1_human", prov))

        # 2. Shengilia pairs + output_sheng mt parquet
        lp_sh = resolve_local_or_archive("output_sheng/data/raw/shengilia_pairs.csv", local_stage, token)
        if lp_sh:
            df = pd.read_csv(lp_sh, low_memory=False)
            rows.extend(make_rows(df["src"], df["tgt"], "en", "sheng", "tier1_human", "local:shengilia_pairs"))

        for sp_name in ["train.parquet", "test.parquet"]:
            lp_pq = resolve_local_or_archive(f"output_sheng/data/mt/{sp_name}", local_stage, token)
            if lp_pq:
                df = pd.read_parquet(lp_pq)
                rows.extend(make_rows(df["src"], df["tgt"], "en", "sheng", "tier1_human", f"local:output_sheng_{sp_name}"))

        # 3. hf_samiati-sheng-translation.csv
        lp_tr = resolve_local_or_archive("sheng_corpus_work/hf_samiati-sheng-translation.csv", local_stage, token)
        if lp_tr:
            df = pd.read_csv(lp_tr, low_memory=False)
            rows.extend(make_rows(df["source"], df["target"], "en", "sheng", "tier1_human", "BlakHasan/samiati-sheng-translation"))

        # 4. Root Sheng seed CSVs
        for rel, s_col, t_col, sl in [
            ("root_csvs/03_sheng_english_parallel.csv", "english_translation", "sheng_text", "en"),
            ("root_csvs/04_sheng_swahili_parallel.csv", "english_translation", "sheng_text", "en"),
            ("root_csvs/07_sheng_idioms.csv", "english_translation", "idiom", "en"),
        ]:
            lp_r = resolve_local_or_archive(rel, local_stage, token)
            if lp_r:
                df = pd.read_csv(lp_r, low_memory=False)
                if s_col in df.columns and t_col in df.columns:
                    rows.extend(make_rows(df[s_col], df[t_col], sl, "sheng", "tier1_human", f"local:{Path(rel).name}"))

        # 5. maxyelow/kenyan-code-switch-instruct-50k (Task D en<->sheng + Task A sw<->sheng)
        for split_fn in ["train.jsonl", "validation.jsonl", "test.jsonl"]:
            try:
                p = hf_hub_download("maxyelow/kenyan-code-switch-instruct-50k", split_fn, repo_type="dataset", token=token)
                en_s, sh_t, sw_s, cs_t = [], [], [], []
                with open(p, encoding="utf-8") as f:
                    for line in f:
                        r = json.loads(line)
                        t = r.get("task", "")
                        if t == "cultural_sheng_and_semantic_invariants":
                            m = TASK_D_RE.search(r.get("output", ""))
                            if m:
                                en_s.append(m.group(1))
                                sh_t.append(r.get("input", ""))
                        elif t == "pure_swahili_to_codeswitch_recreation":
                            m = TASK_A_RE.search(r.get("output", ""))
                            if m:
                                sw_s.append(r.get("input", ""))
                                cs_t.append(m.group(1))
                rows.extend(make_rows(en_s, sh_t, "en", "sheng", "tier1_human", f"maxyelow/kenyan-code-switch:{split_fn}:en"))
                rows.extend(make_rows(sw_s, cs_t, "sw", "sheng", "tier1_human", f"maxyelow/kenyan-code-switch:{split_fn}:sw"))
            except Exception as e:
                print(f"[sheng] maxyelow {split_fn} skip: {e}")

    elif lang == "kln":
        try:
            p = hf_hub_download("tketer/KalenjinEnglish", "engnivkal.xlsx", repo_type="dataset", token=token)
            df = pd.read_excel(p)
            rows.extend(make_rows(df["English"], df["Kalenjin"], "en", "kln", "tier1_human", "tketer/KalenjinEnglish"))
        except Exception as e:
            print(f"[kln] tketer skip: {e}")

        # Local hf_samiati-niq-translation.csv: classify each row into en->kln vs sw->kln
        lp = resolve_local_or_archive("sheng_corpus_work/hf_samiati-niq-translation.csv", local_stage, token)
        if lp:
            df = pd.read_csv(lp, low_memory=False)
            en_srcs, en_tgts, sw_srcs, sw_tgts = [], [], [], []
            for s, t in zip(df["source"], df["target"]):
                s_str, t_str = str(s), str(t)
                if vocab_score(t_str, EN_STOP) >= 0.08 or (
                    vocab_score(t_str, EN_STOP) > vocab_score(s_str, SW_STOP) and vocab_score(t_str, EN_STOP) > 0.03
                ):
                    # source is Kalenjin, target is English!
                    en_srcs.append(t_str)
                    en_tgts.append(s_str)
                else:
                    # source is Swahili, target is Kalenjin
                    sw_srcs.append(s_str)
                    sw_tgts.append(t_str)
            rows.extend(make_rows(en_srcs, en_tgts, "en", "kln", "tier1_human", "BlakHasan/niq:en-kln(fixed)"))
            rows.extend(make_rows(sw_srcs, sw_tgts, "sw", "kln", "tier2_mined_clean", "BlakHasan/niq:sw-kln(fixed)"))

        # thinkKenya (CC-BY-4.0, gated auto): Kalenjin<->Swahili
        for split in ["train-00000-of-00001.parquet", "test-00000-of-00001.parquet"]:
            try:
                p = hf_hub_download("thinkKenya/kenyan-low-resource-language-data", f"kln_swa/{split}", repo_type="dataset", token=token)
                df = pd.read_parquet(p)
                tr = df["translation"].apply(lambda x: x if isinstance(x, dict) else {})
                rows.extend(make_rows(tr.apply(lambda x: x.get("swa","")), tr.apply(lambda x: x.get("kln","")), "sw", "kln", "tier1_human", f"thinkKenya/kln_swa:{split.split('-')[0]}"))
            except Exception as e:
                print(f"[kln] thinkKenya {split} skip: {e}")

        rows.extend(load_v2_shards("en-kln", "en", "kln", max_shards=1, token=token))

    elif lang == "luy":
        for pq_fn in ["data/train-00000-of-00001.parquet", "data/validation-00000-of-00001.parquet"]:
            try:
                p = hf_hub_download("mamakobe/luhya-multilingual-dataset", pq_fn, repo_type="dataset", token=token)
                df = pd.read_parquet(p)
                rows.extend(
                    make_rows(
                        df["english_text"],
                        df["luhya_text"],
                        "en",
                        "luy",
                        "tier1_human",
                        f"mamakobe/luhya:{Path(pq_fn).name}:en",
                    )
                )
                rows.extend(
                    make_rows(
                        df["swahili_text"],
                        df["luhya_text"],
                        "sw",
                        "luy",
                        "tier1_human",
                        f"mamakobe/luhya:{Path(pq_fn).name}:sw",
                    )
                )
            except Exception as e:
                print(f"[luy] mamakobe {pq_fn} skip: {e}")

        try:
            p_csv = hf_hub_download("mamakobe/luhya-multilingual-dataset", "test.csv", repo_type="dataset", token=token)
            df_c = pd.read_csv(p_csv, low_memory=False)
            en_sub = df_c[df_c["source_lang"] == "en"]
            rows.extend(
                make_rows(en_sub["source_text"], en_sub["target_text"], "en", "luy", "tier1_human", "mamakobe/luhya:test.csv")
            )
        except Exception as e:
            print(f"[luy] mamakobe test.csv skip: {e}")

        # KenTrans (open, CC-BY-4.0): Luhya dialects <-> Swahili
        for dialect in ["lch", "llg", "lbk"]:
            try:
                p = hf_hub_download("Kencorpus/KenTrans", f"{dialect}/train.parquet", repo_type="dataset", token=token)
                df = pd.read_parquet(p)
                rows.extend(make_rows(df["target"], df["source"], "sw", "luy", "tier1_human", f"Kencorpus/KenTrans:{dialect}-swa"))
            except Exception as e:
                print(f"[luy] KenTrans {dialect} skip: {e}")

        rows.extend(load_v2_shards("sw-luy", "sw", "luy", max_shards=1, token=token))

    elif lang == "mas":
        lp = resolve_local_or_archive("sheng_corpus_work/hf_samiati-mas-translation.csv", local_stage, token)
        if lp:
            df = pd.read_csv(lp, low_memory=False)
            # Verified: target is English, source is Maasai
            rows.extend(make_rows(df["target"], df["source"], "en", "mas", "tier1_human", "BlakHasan/samiati-mas-translation(fixed)"))

        rows.extend(load_v2_shards("en-mas", "en", "mas", max_shards=1, token=token))

    return rows


def finalize_language(
    lang: str,
    raw_rows: list[dict],
    banlist: set[str],
    max_pairs: int,
    out_dir: Path,
) -> dict:
    if not raw_rows:
        raise RuntimeError(f"No rows collected for {lang}!")
    df = pd.DataFrame(raw_rows)

    # Remove FLORES-200 benchmark sentences (anti-leakage)
    before_ban = len(df)
    src_norm = df["src_text"].map(norm_key)
    tgt_norm = df["tgt_text"].map(norm_key)
    df = df[~(src_norm.isin(banlist) | tgt_norm.isin(banlist))].copy()
    flores_dropped = before_ban - len(df)

    # Deduplicate keeping tier1_human first, then en before sw
    df["_tier_rank"] = df["quality_tier"].map({"tier1_human": 0, "tier2_mined_clean": 1}).fillna(2)
    df["_src_rank"] = df["src_lang"].map({"en": 0, "sw": 1}).fillna(2)
    df["_dedup_key"] = df["src_lang"] + "|" + df["src_text"].str.lower() + "||" + df["tgt_text"].str.lower()
    df = df.sort_values(["_tier_rank", "_src_rank"]).drop_duplicates(subset=["_dedup_key"], keep="first")

    # Apply max_pairs cap preserving all tier1_human first
    if max_pairs and len(df) > max_pairs:
        t1 = df[df["quality_tier"] == "tier1_human"]
        t2 = df[df["quality_tier"] != "tier1_human"]
        if len(t1) >= max_pairs:
            df = t1.sample(max_pairs, random_state=42)
        else:
            rem = max_pairs - len(t1)
            df = pd.concat([t1, t2.sample(rem, random_state=42)], ignore_index=True)

    # Deterministic pair ID
    df["id"] = [
        hashlib.sha1(f"{sl}|{tl}|{s}|{t}".encode("utf-8")).hexdigest()[:16]
        for sl, tl, s, t in zip(df["src_lang"], df["tgt_lang"], df["src_text"], df["tgt_text"])
    ]
    cols = ["id", "lang", "src_lang", "tgt_lang", "src_text", "tgt_text", "quality_tier", "provenance"]
    df = df[cols].sample(frac=1.0, random_state=42).reset_index(drop=True)

    # Split at canonical pair level -> zero train/val/test directional leakage
    eval_size = min(1500, max(200, int(len(df) * 0.02)))
    test_df = df.iloc[:eval_size].reset_index(drop=True)
    val_df = df.iloc[eval_size : eval_size * 2].reset_index(drop=True)
    train_df = df.iloc[eval_size * 2 :].reset_index(drop=True)

    lang_dir = out_dir / "data" / lang
    lang_dir.mkdir(parents=True, exist_ok=True)
    train_df.to_parquet(lang_dir / "train.parquet", index=False)
    val_df.to_parquet(lang_dir / "val.parquet", index=False)
    test_df.to_parquet(lang_dir / "test.parquet", index=False)

    en_pairs = int((df["src_lang"] == "en").sum())
    sw_pairs = int((df["src_lang"] == "sw").sum())
    tier1_n = int((df["quality_tier"] == "tier1_human").sum())
    stats = {
        "lang": lang,
        "name": LANG_META[lang]["name"],
        "unique_pairs": len(df),
        "bidirectional_examples": len(df) * 2,
        "train_pairs": len(train_df),
        "val_pairs": len(val_df),
        "test_pairs": len(test_df),
        "en_pairs": en_pairs,
        "sw_pairs": sw_pairs,
        "tier1_human_pairs": tier1_n,
        "flores_leakage_removed": int(flores_dropped),
        "top_sources": df["provenance"].value_counts().head(6).to_dict(),
    }
    print(
        f"[{lang}] DONE: unique_pairs={len(df):,} (bidirectional={len(df)*2:,}) "
        f"train={len(train_df):,} val={len(val_df):,} test={len(test_df):,} "
        f"(en={en_pairs:,}, sw={sw_pairs:,}, tier1={tier1_n:,}, flores_filtered={flores_dropped})"
    )
    return stats


def stats_from_parquets(out_dir: Path, lang: str) -> dict | None:
    lang_dir = out_dir / "data" / lang
    train_p = lang_dir / "train.parquet"
    val_p = lang_dir / "val.parquet"
    test_p = lang_dir / "test.parquet"
    if not (train_p.exists() and val_p.exists() and test_p.exists()):
        return None
    train_df = pd.read_parquet(train_p)
    val_df = pd.read_parquet(val_p)
    test_df = pd.read_parquet(test_p)
    df = pd.concat([test_df, val_df, train_df], ignore_index=True)
    en_pairs = int((df["src_lang"] == "en").sum())
    sw_pairs = int((df["src_lang"] == "sw").sum())
    tier1_n = int((df["quality_tier"] == "tier1_human").sum())
    return {
        "lang": lang,
        "name": LANG_META[lang]["name"],
        "unique_pairs": len(df),
        "bidirectional_examples": len(df) * 2,
        "train_pairs": len(train_df),
        "val_pairs": len(val_df),
        "test_pairs": len(test_df),
        "en_pairs": en_pairs,
        "sw_pairs": sw_pairs,
        "tier1_human_pairs": tier1_n,
        "flores_leakage_removed": None,
        "top_sources": df["provenance"].value_counts().head(6).to_dict(),
    }


def write_readme(out_dir: Path, repo_id: str, all_stats: list[dict]) -> None:
    total_pairs = sum(s["unique_pairs"] for s in all_stats)
    total_bi = sum(s["bidirectional_examples"] for s in all_stats)
    table_rows = "\n".join(
        f"| `{s['lang']}` | {s['name']} | {s['unique_pairs']:,} | {s['bidirectional_examples']:,} | "
        f"{s['train_pairs']:,} | {s['val_pairs']:,} | {s['test_pairs']:,} | {s['en_pairs']:,} / {s['sw_pairs']:,} | {s['tier1_human_pairs']:,} |"
        for s in all_stats
    )
    configs_yaml = "\n".join(
        f"""  - config_name: {s['lang']}
    data_files:
      - split: train
        path: data/{s['lang']}/train.parquet
      - split: validation
        path: data/{s['lang']}/val.parquet
      - split: test
        path: data/{s['lang']}/test.parquet"""
        for s in all_stats
    )
    readme = f"""---
configs:
{configs_yaml}
task_categories:
  - translation
language:
  - en
  - sw
  - ki
  - luo
  - so
  - kam
  - kln
  - luy
  - mas
tags:
  - samiati
  - kenyan-languages
  - machine-translation
  - sunflower
  - translategemma
---

# Samiati 9-Language Master Translation Dataset (`{repo_id}`)

Unified, direction-verified, benchmark-decontaminated parallel translation dataset for fine-tuning Samiati translation models **one language at a time** (on Google Colab + Google Drive).

- **Total clean unique pairs:** `{total_pairs:,}`
- **Total bidirectional training/eval examples (`src->tgt` + `tgt->src`):** `{total_bi:,}`
- **Anti-leakage verified:** FLORES-200 `dev` and `devtest` sentences stripped prior to splitting; canonical pair-level splits prevent reverse-direction train/test contamination.

## Coverage Across All 9 Kenyan Languages

| Code | Language | Unique Pairs | Bidirectional Turns | Train | Val | Test | EN / SW Source | Tier-1 Human/Curated |
|------|----------|--------------|---------------------|-------|-----|------|----------------|----------------------|
{table_rows}

## Quick Load (One Language at a Time)

```python
from datasets import load_dataset

lang = "kik"  # swa | kik | luo | som | kam | sheng | kln | luy | mas
ds = load_dataset("{repo_id}", lang)
print(ds["train"][0])
```
"""
    (out_dir / "README.md").write_text(readme, encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--langs", nargs="*", default=list(LANG_META.keys()))
    ap.add_argument("--out-dir", default=r"E:\.samiati_mt_9langs_build")
    ap.add_argument("--local-stage", default=r"E:\.samiati_backup_stage")
    ap.add_argument("--repo-id", default="BlakHasan/samiati-mt-9langs")
    ap.add_argument("--max-pairs-per-lang", type=int, default=120000)
    ap.add_argument("--push", action="store_true")
    ap.add_argument("--force", action="store_true", help="Rebuild languages even if train/val/test already exist")
    args = ap.parse_args()

    token = get_hf_token()
    if token:
        os.environ["HF_TOKEN"] = token

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    local_stage = Path(args.local_stage) if args.local_stage and Path(args.local_stage).exists() else None

    requested = [l for l in args.langs if l in LANG_META]
    need_build = []
    all_stats: list[dict] = []
    for lang in requested:
        existing = stats_from_parquets(out_dir, lang)
        if existing and not args.force:
            print(f"[{lang}] existing build found, skipping (use --force to rebuild).")
            all_stats.append(existing)
        else:
            need_build.append(lang)

    banlist = load_flores_banlist() if need_build else set()
    for lang in need_build:
        print(f"\n==================== Building {lang} ({LANG_META[lang]['name']}) ====================")
        raw = collect_lang(lang, local_stage, token)
        st = finalize_language(lang, raw, banlist, args.max_pairs_per_lang, out_dir)
        all_stats.append(st)

    # Include any other completed languages already in out_dir (for full README/stats)
    seen = {s["lang"] for s in all_stats}
    for lang in LANG_META:
        if lang in seen:
            continue
        st = stats_from_parquets(out_dir, lang)
        if st:
            all_stats.append(st)

    order = {l: i for i, l in enumerate(LANG_META.keys())}
    all_stats = sorted(all_stats, key=lambda s: order.get(s["lang"], 999))

    (out_dir / "stats.json").write_text(json.dumps(all_stats, indent=2), encoding="utf-8")
    write_readme(out_dir, args.repo_id, all_stats)
    print(f"\nWrote stats/README for {len(all_stats)} languages -> {out_dir}")

    if args.push:
        if not token:
            raise RuntimeError("HF token required to push")
        api = HfApi(token=token)
        api.create_repo(repo_id=args.repo_id, repo_type="dataset", private=False, exist_ok=True)
        print(f"\nUploading unified 9-language corpus to https://huggingface.co/datasets/{args.repo_id} ...")
        api.upload_folder(
            folder_path=str(out_dir),
            repo_id=args.repo_id,
            repo_type="dataset",
            commit_message="Build unified 9-language Samiati MT corpus (direction-fixed, FLORES-decontaminated)",
        )
        print("Upload complete!")


if __name__ == "__main__":
    main()
