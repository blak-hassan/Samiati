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
  ki: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Home',
      phrase_translation: 'How are you?',
      sentence_translation: 'We will meet at the market tomorrow.',
    },
    review: { prompt: 'How are you?', answer: 'Wĩ mwega?' },
  },
  luo: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Friend',
      phrase_translation: 'Good morning.',
      sentence_translation: 'I am going to the market.',
    },
    review: { prompt: 'Good morning.', answer: 'Oyawore.' },
  },
  luy: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Peace',
      phrase_translation: 'Welcome home.',
      sentence_translation: 'Let us meet tomorrow morning.',
    },
    review: { prompt: 'Peace / Hello.', answer: 'Mulembe.' },
  },
  kam: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Rain',
      phrase_translation: 'How are you doing?',
      sentence_translation: 'We are heading to the market.',
    },
    review: { prompt: 'How are you?', answer: 'Wĩ mũseo?' },
  },
  kln: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Friend',
      phrase_translation: 'Good morning.',
      sentence_translation: 'We will meet at home tomorrow.',
    },
    review: { prompt: 'Hello.', answer: 'Chamgei.' },
  },
  mer: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Harvest',
      phrase_translation: 'Welcome back.',
      sentence_translation: 'I am on my way to the shop.',
    },
    review: { prompt: 'Hello.', answer: 'Mũga.' },
  },
  mas: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Home',
      phrase_translation: 'Hello friend.',
      sentence_translation: 'We will meet tomorrow morning.',
    },
    review: { prompt: 'Hello.', answer: 'Supai.' },
  },
  guz: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Morning',
      phrase_translation: 'How did you sleep?',
      sentence_translation: 'We are going to the market.',
    },
    review: { prompt: 'Good morning.', answer: 'Bwakire.' },
  },
  so: {
    sourceLanguage: 'English',
    prompts: {
      lexicon_entry: 'Friend',
      phrase_translation: 'Peace be with you.',
      sentence_translation: 'We will meet at the market tomorrow.',
    },
    review: { prompt: 'Good morning.', answer: 'Subax wanaagsan.' },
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
