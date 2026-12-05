# African language catalog in Changa

The picker contains **2,383 records**: **2,380** language-level entries from the
official Glottolog 5.4 CLDF Africa macroarea, including **50** signed-language
entries, plus **3** explicitly labelled Samiati supplements.

## License and attribution

Harald Hammarström, Robert Forkel, Martin Haspelmath, and Sebastian Bank. 2026.
*Glottolog 5.4*. Leipzig: Max Planck Institute for Evolutionary Anthropology.
[Glottolog](https://glottolog.org) · [CLDF 5.4 release](https://github.com/glottolog/glottolog-cldf/releases/tag/v5.4)
· [CLDF dataset archive](https://doi.org/10.5281/zenodo.3260727).

Derived data released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The generator pins the [official commit](https://github.com/glottolog/glottolog-cldf/tree/84977fcab99ddca540550ba99984a32e908a7fcf/cldf)
and verifies SHA-256 for the CLDF Language and Name tables. No geography coordinates,
personal information, datasets of speech, or training examples are copied.

## Selection and changes

- Retain rows where the semicolon-delimited Glottolog `Macroarea` includes `Africa`
  and `Level` is exactly `language`. Sign entries follow Glottolog's sign classification
  (`Family_ID: sign1238`). Here “spoken” distinguishes non-sign catalog entries;
  this subset may include documented contact or historical varieties and languages
  also used outside Africa.
- Retain the stable Glottocode and an ISO 639-3 code if one is assigned to the row.
  Select up to four alternate names credited directly to Glottolog per entry.
  Preserve Unicode and add a few explicit Samiati search aliases and preferred
  names (such as Kiswahili/Swahili, Kikuyu/Gikuyu, and Dholuo/Luo); the original
  source label remains searchable. Kenyan Sign Language (KSL) is an indexed
  [Glottolog alternative](https://glottolog.org/resource/languoid/id/keny1241).
- `samiati-sheng` is the existing Samiati app label for the [Kenyan contact variety](https://repository.essex.ac.uk/34223/).
  `samiati-kalenjin` and `samiati-luhya` are designated Samiati language-group labels,
  with `group: true`, linked to the Glottolog families
  [Kalenjin](https://glottolog.org/resource/languoid/id/kale1246) and
  [Luyia](https://glottolog.org/resource/languoid/id/luyi1234). None of these
  three supplements is counted as an official language-level row.
- This is a search and identification catalog, not a definitive listing of every
  African language, dialect, or group. A listed language is not automatically
  live for contributions or supported by a translation, ASR, or TTS model.
  `appCode` is present only for mapped Samiati options; the server separately
  checks contribution permissions.

## Reproduce

Run `python scripts/generate-african-language-catalog.py` (Python 3.10+; standard
library only). For an offline build, download the exact pinned `languages.csv`
and `names.csv` and pass `--source-dir PATH`. A mismatched file hash fails fast.
The result is `src/lib/data/african-languages.v5.4.json`. Application runtime
does not fetch Glottolog, and users' searches are not sent to the source website.
