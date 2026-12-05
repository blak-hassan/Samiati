import catalog from './data/african-languages.v5.4.json';

export type AfricanLanguage = {
  readonly id: string;
  readonly name: string;
  readonly aliases?: readonly string[];
  readonly iso?: string;
  readonly appCode?: string;
  readonly kind: 'spoken' | 'sign';
  readonly group?: true;
};

/** Glottolog 5.4 Africa language-level subset plus three explicitly documented Samiati supplements. */
export const AFRICAN_LANGUAGE_CATALOG: readonly AfricanLanguage[] = catalog as AfricanLanguage[];
const byId = new Map(AFRICAN_LANGUAGE_CATALOG.map((language) => [language.id, language]));

export function getAfricanLanguageById(id: string): AfricanLanguage | undefined {
  return byId.get(id);
}

function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/['’ʼ]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

let index:
  { language: AfricanLanguage; name: string; keys: string[]; codes: string[] }[] | undefined;

export function searchAfricanLanguages(query: string, limit = 50): AfricanLanguage[] {
  const count = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  if (!count) return [];
  const needle = normalize(query);
  if (!needle) return AFRICAN_LANGUAGE_CATALOG.slice(0, count);
  const words = needle.split(' ');
  index ??= AFRICAN_LANGUAGE_CATALOG.map((language) => ({
    language,
    name: normalize(language.name),
    keys: (language.aliases ?? []).map(normalize),
    codes: [language.id, language.iso, language.appCode]
      .filter((code): code is string => Boolean(code))
      .map(normalize),
  }));
  const ranked = index.flatMap(({ language, name, keys, codes }) => {
    const labels = [name, ...keys];
    const rank =
      name === needle
        ? 0
        : keys.includes(needle) || codes.includes(needle)
          ? 1
          : name.startsWith(needle)
            ? 2
            : keys.some((key) => key.startsWith(needle))
              ? 3
              : [...labels, ...codes].some((key) => words.every((word) => key.includes(word)))
                ? 4
                : -1;
    return rank < 0 ? [] : [{ language, rank }];
  });
  return ranked
    .sort((a, b) => a.rank - b.rank)
    .slice(0, count)
    .map(({ language }) => language);
}
