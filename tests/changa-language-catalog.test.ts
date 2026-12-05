import { describe, expect, it } from 'vitest';
import {
  AFRICAN_LANGUAGE_CATALOG,
  getAfricanLanguageById,
  searchAfricanLanguages,
} from '../src/lib/changaLanguageCatalog';

describe('pinned Africa language catalog', () => {
  it('contains distinct stable identifiers, 2,380 official rows and 50 sign rows', () => {
    expect(AFRICAN_LANGUAGE_CATALOG).toHaveLength(2383);
    expect(new Set(AFRICAN_LANGUAGE_CATALOG.map((entry) => entry.id)).size).toBe(2383);
    const official = AFRICAN_LANGUAGE_CATALOG.filter((entry) =>
      /^[a-z0-9]{4}[0-9]{4}$/.test(entry.id)
    );
    expect(official).toHaveLength(2380);
    expect(official.filter((entry) => entry.kind === 'sign')).toHaveLength(50);
    expect(official.some((entry) => /[^\u0000-\u007f]/u.test(entry.name))).toBe(true);
    for (const entry of AFRICAN_LANGUAGE_CATALOG) {
      expect(entry.name).not.toMatch(/\uFFFD/u);
      if (entry.iso) expect(entry.iso).toMatch(/^[a-z]{3}$/);
      if (entry.aliases) expect(new Set(entry.aliases).size).toBe(entry.aliases.length);
    }
  });

  it('finds aliases, accented or plain input, sign languages, and app codes', () => {
    expect(searchAfricanLanguages('Swahili')[0]).toMatchObject({
      id: 'swah1253',
      name: 'Kiswahili',
      appCode: 'sw',
    });
    expect(searchAfricanLanguages('Luo')[0]).toMatchObject({ id: 'luok1236', name: 'Dholuo' });
    expect(searchAfricanLanguages('G\u0129k\u0169y\u0169')[0]).toMatchObject({ id: 'kiku1240' });
    expect(getAfricanLanguageById('kiku1240')?.aliases).toContain('G\u0129k\u0169y\u0169');
    expect(searchAfricanLanguages('Kenyan Sign Language')[0]).toMatchObject({
      id: 'keny1241',
      iso: 'xki',
      kind: 'sign',
    });
    expect(searchAfricanLanguages('yor')[0]).toMatchObject({ id: 'yoru1245', iso: 'yor' });
    expect(searchAfricanLanguages('the language that is not real')).toEqual([]);
    expect(searchAfricanLanguages('', 8)).toHaveLength(8);
  });

  it('keeps first-class Samiati groups separate from official language-level classifications', () => {
    expect(getAfricanLanguageById('samiati-sheng')).toMatchObject({
      name: 'Sheng',
      appCode: 'sheng',
    });
    expect(searchAfricanLanguages('Luyia')[0]).toMatchObject({
      id: 'samiati-luhya',
      group: true,
      appCode: 'luy',
    });
    expect(searchAfricanLanguages('kln')[0]).toMatchObject({
      id: 'samiati-kalenjin',
      group: true,
      appCode: 'kln',
    });
    expect(getAfricanLanguageById('kale1246')).toBeUndefined();
    expect(getAfricanLanguageById('luyi1234')).toBeUndefined();
  });
});
