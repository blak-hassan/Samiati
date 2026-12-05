export type ChallengeTaskKind = 'lexicon_entry' | 'phrase_translation' | 'sentence_translation';

export type ChallengeTypeId =
  'lexicon_entry' | 'phrase_translation' | 'sentence_translation' | 'mixed';

export interface ChallengeTypeOption {
  readonly id: ChallengeTypeId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly taskTypes: readonly ChallengeTaskKind[];
}

export const CHALLENGE_TYPE_OPTIONS: readonly ChallengeTypeOption[] = [
  {
    id: 'lexicon_entry',
    label: 'Words & Vocabulary (Lexicon)',
    shortLabel: 'Words & Vocabulary',
    description: 'Single words, slang, kitchen terms, and domain vocabulary.',
    taskTypes: ['lexicon_entry'],
  },
  {
    id: 'phrase_translation',
    label: 'Everyday Phrases & Expressions',
    shortLabel: 'Everyday Phrases',
    description: 'Short greetings, market bargaining, commute, and conversational phrases.',
    taskTypes: ['phrase_translation'],
  },
  {
    id: 'sentence_translation',
    label: 'Sentences, Proverbs & Stories',
    shortLabel: 'Sentences & Proverbs',
    description: 'Full sentences, methali/proverbs, and contextual translations.',
    taskTypes: ['sentence_translation'],
  },
  {
    id: 'mixed',
    label: 'Mixed Language Drive (Words + Phrases + Sentences)',
    shortLabel: 'Mixed Drive',
    description: 'Combines vocabulary, phrases, and full-sentence prompts in one challenge.',
    taskTypes: ['lexicon_entry', 'phrase_translation', 'sentence_translation'],
  },
] as const;

export interface ChallengeTemplate {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly typeId: ChallengeTypeId;
  readonly description: string;
  readonly suggestedGoal: number;
  readonly suggestedDurationDays: number;
  readonly samplePrompts: readonly string[];
}

export const CUSTOM_CHALLENGE_TITLE_VALUE = '__custom__';

export const CHALLENGE_TEMPLATES: readonly ChallengeTemplate[] = [
  {
    id: 'sheng-slang',
    title: 'Nairobi Sheng Slang Pack',
    category: 'Words & Slang',
    typeId: 'lexicon_entry',
    description:
      'Collect current everyday Sheng words and expressions used across neighborhoods, with clear meanings.',
    suggestedGoal: 50,
    suggestedDurationDays: 7,
    samplePrompts: ['Best friend', 'Hurry up', 'Money / cash'],
  },
  {
    id: 'market-bargaining',
    title: 'Everyday Market & Shopping Phrases',
    category: 'Daily Life',
    typeId: 'phrase_translation',
    description:
      'Translate practical phrases for asking prices, bargaining politely, and buying produce at the market.',
    suggestedGoal: 50,
    suggestedDurationDays: 7,
    samplePrompts: ['How much is this?', 'Please reduce the price a little', 'Give me two kilos'],
  },
  {
    id: 'greetings-polite',
    title: 'Greetings & Respectful Responses',
    category: 'Daily Life',
    typeId: 'phrase_translation',
    description:
      'Capture natural greetings, warm check-ins, and respectful replies for elders, neighbors, and friends.',
    suggestedGoal: 50,
    suggestedDurationDays: 7,
    samplePrompts: ['Good morning, how did you sleep?', 'Welcome home', 'Greet everyone at home'],
  },
  {
    id: 'matatu-commute',
    title: 'Matatu, Commute & Giving Directions',
    category: 'Flash Sprint',
    typeId: 'phrase_translation',
    description:
      'A fast 3-day sprint collecting everyday travel, stage, fare, and street-direction expressions.',
    suggestedGoal: 40,
    suggestedDurationDays: 3,
    samplePrompts: [
      'Drop me at the next stage',
      'Turn left after the market',
      'How much is the fare?',
    ],
  },
  {
    id: 'kitchen-foods',
    title: 'Home, Kitchen & Traditional Foods',
    category: 'Culture & Heritage',
    typeId: 'lexicon_entry',
    description:
      'Document names of traditional dishes, cooking tools, ingredients, and family kitchen terms.',
    suggestedGoal: 60,
    suggestedDurationDays: 14,
    samplePrompts: ['Wooden cooking stick', 'Fermented porridge', 'Three-stone hearth'],
  },
  {
    id: 'proverbs-wisdom',
    title: 'Proverbs, Methali & Wisdom from Home',
    category: 'Culture & Heritage',
    typeId: 'sentence_translation',
    description:
      'Collect well-known proverbs and translate both their wording and the everyday situation where they fit.',
    suggestedGoal: 50,
    suggestedDurationDays: 14,
    samplePrompts: [
      'Patience pays off in the end',
      'Unity is strength',
      'A guest brings blessing to a home',
    ],
  },
  {
    id: 'health-clinic',
    title: 'Health, Clinic & Everyday Care Vocabulary',
    category: 'Public Impact',
    typeId: 'lexicon_entry',
    description:
      'Build accurate local-language words for describing symptoms, clinic visits, and family care.',
    suggestedGoal: 100,
    suggestedDurationDays: 14,
    samplePrompts: ['Headache', 'Take after meals', 'Fever / high temperature'],
  },
  {
    id: 'farming-seasons',
    title: 'Farming, Weather & Seasons Lexicon',
    category: 'Public Impact',
    typeId: 'lexicon_entry',
    description:
      'Collect agricultural, soil, rainfall, planting, and harvest terms used in local communities.',
    suggestedGoal: 80,
    suggestedDurationDays: 14,
    samplePrompts: ['Short rains', 'Seedling nursery', 'Harvest season'],
  },
  {
    id: 'digital-mobile-money',
    title: 'Tech, Mobile Money & Digital Life Phrases',
    category: 'Modern Language',
    typeId: 'phrase_translation',
    description:
      'Translate everyday mobile money, phone, internet, and customer-support phrases into natural speech.',
    suggestedGoal: 60,
    suggestedDurationDays: 7,
    samplePrompts: [
      'Send me your phone number',
      'The network is slow today',
      'Confirm the transaction',
    ],
  },
  {
    id: 'regional-dialects',
    title: 'Regional Dialects & Everyday Conversations',
    category: 'Dialects',
    typeId: 'mixed',
    description:
      'Compare how everyday words, phrases, and full sentences are spoken naturally across regions.',
    suggestedGoal: 100,
    suggestedDurationDays: 14,
    samplePrompts: ['Where are you heading?', 'It is about to rain', 'Let us eat together'],
  },
] as const;

export const CHALLENGE_GOAL_PRESETS = [25, 50, 100, 200] as const;

export const CHALLENGE_TIMELINE_PRESETS = [
  { value: '3', label: '3 days (Flash sprint)' },
  { value: '7', label: '7 days (Weekly challenge)' },
  { value: '14', label: '14 days (Two-week drive)' },
  { value: '30', label: '30 days (Monthly drive)' },
  { value: 'none', label: 'No deadline (until goal reached)' },
  { value: 'custom', label: 'Custom end date' },
] as const;

export function getChallengeTemplate(id: string): ChallengeTemplate | undefined {
  return CHALLENGE_TEMPLATES.find((item) => item.id === id);
}

export function getChallengeTypeOption(id: ChallengeTypeId): ChallengeTypeOption {
  return CHALLENGE_TYPE_OPTIONS.find((item) => item.id === id) ?? CHALLENGE_TYPE_OPTIONS[1];
}

export function inferChallengeTypeId(taskTypes: readonly string[]): ChallengeTypeId {
  if (taskTypes.length > 1) return 'mixed';
  const only = taskTypes[0];
  if (
    only === 'lexicon_entry' ||
    only === 'phrase_translation' ||
    only === 'sentence_translation'
  ) {
    return only;
  }
  return 'phrase_translation';
}
