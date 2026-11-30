import type { CHANGA_LANGUAGE_OPTIONS } from '@/lib/changa';

export type PreviewLanguage = (typeof CHANGA_LANGUAGE_OPTIONS)[number]['id'];

export const previewTaskKinds = [
  'lexicon_entry',
  'phrase_translation',
  'sentence_translation',
] as const;

export type PreviewTaskKind = (typeof previewTaskKinds)[number];

type LanguageExamples = {
  sourceLanguage: string;
  prompts: Record<PreviewTaskKind, string>;
  review: { prompt: string; answer: string };
};

export const previewExamples: Record<PreviewLanguage, LanguageExamples> = {
  sheng: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Money',
      phrase_translation: 'See you later.',
      sentence_translation: 'I’m on my way to the market.',
    },
    review: { prompt: 'Do you have any money?', answer: 'Uko na doo?' },
  },
  sw: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Friend',
      phrase_translation: 'You’re welcome.',
      sentence_translation: 'We’ll meet outside the shop.',
    },
    review: { prompt: 'We’ll meet tomorrow.', answer: 'Tutakutana kesho.' },
  },
  en: {
    sourceLanguage: 'Kiswahili',
    prompts: {
      lexicon_entry: 'Rafiki',
      phrase_translation: 'Karibu tena.',
      sentence_translation: 'Tutakutana sokoni kesho.',
    },
    review: { prompt: 'Asante kwa msaada wako.', answer: 'Thank you for your help.' },
  },
};

export const previewCampaigns = [
  {
    title: 'Everyday words',
    description: 'Build a glossary of the words people use at home, at work, and around town.',
    kind: 'lexicon_entry',
    accepted: 18,
    goal: 40,
  },
  {
    title: 'Conversations in context',
    description: 'Translate full sentences about everyday plans, places, and conversations.',
    kind: 'sentence_translation',
    accepted: 12,
    goal: 30,
  },
] as const;
