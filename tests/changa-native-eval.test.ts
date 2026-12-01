// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { NATIVE_EVAL_PROMPTS } from './data/native-eval-prompts';

describe('native speaker evaluation corpus', () => {
  it('has unique ids and required fields', () => {
    const ids = NATIVE_EVAL_PROMPTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const prompt of NATIVE_EVAL_PROMPTS) {
      expect(prompt.id).toMatch(/^[a-z0-9-]+$/);
      expect(prompt.language).toMatch(/^(sheng|sw|en)$/);
      expect(prompt.prompt.trim().length).toBeGreaterThan(0);
      expect(prompt.expectations.length).toBeGreaterThan(0);
    }
  });

  it('covers mixed-language inputs', () => {
    expect(NATIVE_EVAL_PROMPTS.some((p) => p.mixedLanguage)).toBe(true);
  });

  it('covers all three supported languages', () => {
    const languages = new Set(NATIVE_EVAL_PROMPTS.map((p) => p.language));
    expect(languages).toEqual(new Set(['sheng', 'sw', 'en']));
  });
});
