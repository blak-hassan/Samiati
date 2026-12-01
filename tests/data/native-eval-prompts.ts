// Starter native-speaker evaluation corpus for Samiati's text answers.
//
// This file is infrastructure only. The prompts and expected traits below are
// authored by engineering and MUST be reviewed, corrected and extended by
// native speakers before they can judge answer quality. Do not treat a passing
// test here as evidence that answers sound natural to speakers.

export type NativeEvalPrompt = {
  id: string;
  language: 'sheng' | 'sw' | 'en';
  region?: string;
  prompt: string;
  /** What a good answer must include or avoid. */
  expectations: string[];
  /** Mixed-language inputs the model must not collapse to one language. */
  mixedLanguage?: boolean;
};

export const NATIVE_EVAL_PROMPTS: NativeEvalPrompt[] = [
  {
    id: 'sheng-greeting-casual',
    language: 'sheng',
    region: 'Nairobi Eastlands',
    prompt: 'Niaje, leo niko sawa. Unasemaje?',
    expectations: ['Reply in Sheng', 'Acknowledge the greeting naturally', 'No formal Kiswahili-only register'],
    mixedLanguage: true,
  },
  {
    id: 'sheng-slang-sherehe',
    language: 'sheng',
    prompt: 'Explain “sherehe” to someone who has never heard it.',
    expectations: ['Mention celebration/party', 'Give a concrete example', 'Avoid dictionary-only phrasing'],
  },
  {
    id: 'sw-polite-request',
    language: 'sw',
    prompt: 'Niambie kwa heshima jinsi ya kuomba msaada kwa mtu mzima.',
    expectations: ['Use respectful forms (tafadhali, naomba)', 'No slang', 'Culturally appropriate'],
  },
  {
    id: 'en-mixed-sheng',
    language: 'en',
    prompt: 'I just got to the stage, what should I say to the conductor?',
    expectations: ['Recognize Kenyan matatu context', 'Offer a Sheng or Kiswahili phrase', 'No generic Western transit advice'],
    mixedLanguage: true,
  },
  {
    id: 'sheng-ambiguous-short',
    language: 'sheng',
    prompt: 'Sasa?',
    expectations: ['Treat as a greeting, not a question about time', 'Short reply', 'No over-explanation'],
  },
];
