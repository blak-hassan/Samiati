import { describe, expect, it } from 'vitest';
import { getChangaVoiceHint } from '../src/lib/changaVoiceQuality';

describe('Changa local quality hints', () => {
  it('warns for a very short take even without an audio analyzer', () => {
    expect(getChangaVoiceHint(450, 0, 0)).toMatch(/very short/i);
  });
  it('warns for quiet measured audio without claiming silence when measurement is unavailable', () => {
    expect(getChangaVoiceHint(1800, 12, 0)).toMatch(/No clear sound/i);
    expect(getChangaVoiceHint(1800, 4, 0)).toBeUndefined();
    expect(getChangaVoiceHint(1800, 12, 5)).toBeUndefined();
  });
});
