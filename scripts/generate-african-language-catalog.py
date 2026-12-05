"""Generate the Africa language picker from the immutable official Glottolog CLDF release."""

import argparse
import csv
import hashlib
import io
import json
import re
import unicodedata
import urllib.request
from pathlib import Path

PIN = "84977fcab99ddca540550ba99984a32e908a7fcf"
BASE_URL = f"https://raw.githubusercontent.com/glottolog/glottolog-cldf/{PIN}/cldf"
SHA256 = {
    "languages.csv": "ecadbfd440f3d0c28182f676b7e49c6e38fd3d40774c7ae3d90bf28ca137fe90",
    "names.csv": "0b5f8104bcaee6e28edbd92b28c03111229ecb9597f77b87872585da9a461ac3",
}
OUTPUT = Path(__file__).resolve().parents[1] / "src/lib/data/african-languages.v5.4.json"

PREFERRED = {
    "swah1253": ("Kiswahili", "sw", ["Swahili"]),
    "keny1241": ("Kenya-Somali Sign Language", None, ["Kenyan Sign Language", "KSL"]),
    "kiku1240": ("Kikuyu", "ki", ["Gikuyu", "Gĩkũyũ"]),
    "luok1236": ("Dholuo", "luo", ["Luo", "Luo (Kenya and Tanzania)"]),
    "kamb1297": ("Kamba", "kam", ["Akamba", "Kikamba"]),
    "meru1245": ("Meru", "mer", ["Kimeru"]),
    "masa1300": ("Maasai", "mas", ["Masai", "Maa"]),
    "gusi1247": ("Gusii", "guz", ["Ekegusii", "Kisii"]),
    "soma1255": ("Somali", "so", ["Af Soomaali"]),
}
SUPPLEMENTS = [
    {"id": "samiati-sheng", "name": "Sheng", "kind": "spoken", "appCode": "sheng"},
    {"id": "samiati-kalenjin", "name": "Kalenjin", "kind": "spoken", "group": True, "appCode": "kln"},
    {"id": "samiati-luhya", "name": "Luhya", "kind": "spoken", "group": True, "appCode": "luy",
     "aliases": ["Luyia", "Luhia", "Abaluhya"]},
]


def csv_rows(name, source_dir):
    if source_dir:
        data = (source_dir / name).read_bytes()
    else:
        with urllib.request.urlopen(f"{BASE_URL}/{name}", timeout=60) as handle:
            data = handle.read()
    actual = hashlib.sha256(data).hexdigest()
    if actual != SHA256[name]:
        raise ValueError(f"{name}: expected {SHA256[name]}, got {actual}")
    return csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""))


def clean(value):
    return unicodedata.normalize("NFC", " ".join(value.split()))


def generate(source_dir=None):
    result = {}
    primary = {}
    for row in csv_rows("languages.csv", source_dir):
        if row["Level"] != "language" or "Africa" not in row["Macroarea"].split(";"):
            continue
        id_ = row["Glottocode"]
        assert row["ID"] == id_ and re.fullmatch(r"[a-z0-9]{4}[0-9]{4}", id_)
        original = clean(row["Name"])
        name, app_code, aliases = PREFERRED.get(id_, (original, None, []))
        entry = {
            "id": id_, "name": name,
            "kind": "sign" if row["Family_ID"] == "sign1238" else "spoken",
        }
        if re.fullmatch("[a-z]{3}", row["ISO639P3code"]):
            entry["iso"] = row["ISO639P3code"]
        if app_code:
            entry["appCode"] = app_code
        if id_ in result or not name:
            raise ValueError("Duplicate Glottocode or empty label")
        result[id_] = entry
        primary[id_] = list(dict.fromkeys(item for item in [*aliases, original] if item != name))

    # Use alternatives attributed directly to Glottolog, not unreviewed names from every index.
    sourced = {id_: set() for id_ in result}
    for row in csv_rows("names.csv", source_dir):
        id_ = row["Language_ID"]
        if id_ in result and row["Provider"] == "glottolog":
            name = clean(row["Name"])
            if name and name != result[id_]["name"]:
                sourced[id_].add(name)

    for id_, entry in result.items():
        aliases = primary[id_] + sorted(sourced[id_].difference(primary[id_]), key=lambda item: (item.casefold(), item))[:4]
        if aliases:
            entry["aliases"] = aliases
    if len(result) != 2380 or sum(row["kind"] == "sign" for row in result.values()) != 50:
        raise ValueError("Pinned source unexpectedly changed")
    return sorted([*result.values(), *SUPPLEMENTS], key=lambda row: (row["name"].casefold(), row["id"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Offline folder containing the two pinned CSVs.")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    catalog = generate(args.source_dir)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        "[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in catalog) + "\n]\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"Wrote {len(catalog)} entries to {args.output}")
