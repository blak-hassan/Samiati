/**
 * Product availability, not a model quality ranking. A configured route still
 * depends on the deployment and requires evaluation with language speakers.
 * Keep profile proficiency separate from these capabilities.
 */
export interface ProductLanguage {
  code: string;
  name: string;
  nllbCode?: string;
  region: string;
  text: 'configured' | 'planned';
  voice: 'unverified' | 'unavailable';
  note?: string;
}

export const PRODUCT_LANGUAGES: readonly ProductLanguage[] = [
  {
    code: 'sw',
    name: 'Kiswahili',
    nllbCode: 'swh_Latn',
    region: 'East Africa',
    text: 'configured',
    voice: 'unverified',
    note: '“Karibu sana.” Widely spoken across East Africa — ask everyday questions, explore proverbs, or draft messages.',
  },
  {
    code: 'ki',
    name: 'Kikuyu',
    nllbCode: 'kik_Latn',
    region: 'Kenya',
    text: 'configured',
    voice: 'unverified',
    note: '“Wĩ mwega.” Central Kenya’s Gĩkũyũ language — try stories, greetings, and practical questions in your words.',
  },
  {
    code: 'luo',
    name: 'Dholuo',
    nllbCode: 'luo_Latn',
    region: 'East Africa',
    text: 'configured',
    voice: 'unverified',
    note: '“Nadi.” Spoken around Lake Victoria — explore everyday ideas, family sayings, and community writing.',
  },
  {
    code: 'luy',
    name: 'Luhya',
    nllbCode: 'luy_Latn',
    region: 'East Africa',
    text: 'configured',
    voice: 'unverified',
    note: '“Mulembe.” A family of vibrant varieties across Western Kenya — tell us your variety when contributing.',
  },
  {
    code: 'kam',
    name: 'Kamba',
    nllbCode: 'kam_Latn',
    region: 'Kenya',
    text: 'configured',
    voice: 'unverified',
    note: '“Wĩ mũseo.” Spoken across Ukambani — ask practical questions or share cultural expressions through Changa.',
  },
  {
    code: 'kln',
    name: 'Kalenjin',
    nllbCode: 'kln_Latn',
    region: 'East Africa',
    text: 'configured',
    voice: 'unverified',
    note: '“Chamgei.” Encompasses rich Rift Valley varieties — experimental text chat is growing with speaker feedback.',
  },
  {
    code: 'mer',
    name: 'Meru',
    nllbCode: 'mer_Latn',
    region: 'Kenya',
    text: 'configured',
    voice: 'unverified',
    note: '“Mũga.” Spoken on the slopes of Mount Kenya — varieties have distinct needs strengthened by community review.',
  },
  {
    code: 'mas',
    name: 'Maasai',
    nllbCode: 'mas_Latn',
    region: 'East Africa',
    text: 'configured',
    voice: 'unverified',
    note: '“Supai.” Maa language across Kenya and Tanzania — explore text chat and share feedback as coverage deepens.',
  },
  {
    code: 'guz',
    name: 'Gusii',
    region: 'Kenya',
    text: 'planned',
    voice: 'unavailable',
    note: '“Bwakire.” Not connected to chat yet — help shape Ekegusii language support through Changa.',
  },
  {
    code: 'so',
    name: 'Somali',
    region: 'Horn of Africa',
    text: 'planned',
    voice: 'unavailable',
    note: '“Salaan wanaagsan.” Not connected to chat yet — availability will open following speaker evaluation.',
  },
  {
    code: 'sh',
    name: 'Sheng',
    region: 'Kenya',
    text: 'planned',
    voice: 'unavailable',
    note: '“Sasa, mambo vipi.” Kenya’s living urban vernacular — Changa contributions help document evolving usage.',
  },
  {
    code: 'en',
    name: 'English',
    nllbCode: 'eng_Latn',
    region: 'International',
    text: 'configured',
    voice: 'unverified',
    note: '“Hello.” Ask directly in English or bridge smoothly between English and East African languages in any conversation.',
  },
];

export function getProductLanguage(code: string): ProductLanguage | undefined {
  return PRODUCT_LANGUAGES.find((language) => language.code === code || language.nllbCode === code);
}
