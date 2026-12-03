export const MAKTABA_RESOURCE_CATEGORIES = [
  {
    id: 'books',
    label: 'Books',
    description: 'Stories and books to read in African languages.',
  },
  {
    id: 'myths',
    label: 'Myths & oral traditions',
    description: 'Folktales, storytelling and knowledge passed between generations.',
  },
  {
    id: 'songs',
    label: 'Songs & music',
    description: 'Recordings, instruments and musical traditions.',
  },
  {
    id: 'dances',
    label: 'Dances',
    description: 'Movement, performance and the communities that keep them alive.',
  },
  {
    id: 'poems',
    label: 'Poems',
    description: 'Written poetry and spoken voices from Africa and its diaspora.',
  },
] as const;

export type MaktabaResourceCategory = (typeof MAKTABA_RESOURCE_CATEGORIES)[number]['id'];

export interface MaktabaResource {
  id: string;
  title: string;
  category: MaktabaResourceCategory;
  description: string;
  publisher: string;
  region: string;
  languages: readonly string[];
  url: string;
}

// Curated collection links checked in December 2026. These point to the
// publishers' own collections; access and reuse terms are set by each publisher.
export const MAKTABA_RESOURCES: readonly MaktabaResource[] = [
  {
    id: 'african-storybook',
    title: 'African Storybook',
    category: 'books',
    description:
      'Illustrated storybooks for young readers, with translations into African languages and options to read offline or print.',
    publisher: 'Saide',
    region: 'Across Africa',
    languages: ['Multiple African languages', 'English'],
    url: 'https://www.africanstorybook.org/',
  },
  {
    id: 'book-dash',
    title: 'Book Dash library',
    category: 'books',
    description:
      'Free picture books created by African writers and illustrators. Browse by language and theme, then read or download a book.',
    publisher: 'Book Dash',
    region: 'South Africa',
    languages: ['isiXhosa', 'isiZulu', 'Sesotho', 'English', 'More languages'],
    url: 'https://bookdash.org/books/',
  },
  {
    id: 'ewe-stories',
    title: 'Ewe stories and storytellers',
    category: 'myths',
    description:
      'Meet storytellers from Seva, Ghana, through recorded folktales, Ewe transcriptions, English translations and cultural context.',
    publisher: 'Verba Africana',
    region: 'Ghana',
    languages: ['Ewe', 'English'],
    url: 'https://www.verbafricana.org/ewe/b-ewe-tales.htm',
  },
  {
    id: 'iraqw-tales',
    title: 'Iraqw tales',
    category: 'myths',
    description:
      'Explore Iraqw night stories, including a recorded origin tale about cattle, with an English translation and notes on storytelling.',
    publisher: 'Verba Africana',
    region: 'Tanzania',
    languages: ['Iraqw', 'English'],
    url: 'https://verbafricana.org/iraqw/WebsiteFilesTales/main.htm',
  },
  {
    id: 'ilam-audio-archive',
    title: 'International Library of African Music',
    category: 'songs',
    description:
      'Historical field recordings and collection notes documenting musical traditions from communities across sub-Saharan Africa.',
    publisher: 'Rhodes University',
    region: 'Sub-Saharan Africa',
    languages: ['Multiple African languages'],
    url: 'https://digitalarchives.ru.ac.za/s/ilam/item-set',
  },
  {
    id: 'singing-wells',
    title: 'Singing Wells',
    category: 'songs',
    description:
      'Watch performances and explore field reports celebrating East African musicians, instruments and living musical traditions.',
    publisher: 'Singing Wells',
    region: 'East Africa',
    languages: ['Multiple East African languages', 'English'],
    url: 'https://www.singingwells.org/',
  },
  {
    id: 'isukuti-dance',
    title: 'Isukuti dance',
    category: 'dances',
    description:
      'Film and documentation of the celebratory dance, drumming and singing of the Isukha and Idakho communities of western Kenya.',
    publisher: 'UNESCO Intangible Cultural Heritage',
    region: 'Kenya',
    languages: ['English', 'French'],
    url: 'https://ich.unesco.org/en/USL/isukuti-dance-of-isukha-and-idakho-communities-of-western-kenya-00981',
  },
  {
    id: 'mbende-jerusarema',
    title: 'Mbende Jerusarema dance',
    category: 'dances',
    description:
      'Discover the Zezuru Shona dance tradition of eastern Zimbabwe through performance footage and its cultural history.',
    publisher: 'UNESCO Intangible Cultural Heritage',
    region: 'Zimbabwe',
    languages: ['English', 'French'],
    url: 'https://ich.unesco.org/en/RL/mbende-jerusarema-dance-00169',
  },
  {
    id: 'badilisha-poetry',
    title: 'Badilisha Poetry',
    category: 'poems',
    description:
      'Listen to an audio archive of poets from Africa and its diaspora, with poet profiles and performances in many languages.',
    publisher: 'Badilisha Poetry X-Change',
    region: 'Africa & diaspora',
    languages: ['Multiple African languages', 'English'],
    url: 'https://badilishapoetry.com/',
  },
  {
    id: 'poetry-africa-map',
    title: 'Poetry Africa digital map',
    category: 'poems',
    description:
      'Explore poets, performances and the people and organisations behind the Poetry Africa festival through an interactive archive.',
    publisher: 'University of KwaZulu-Natal',
    region: 'Africa & diaspora',
    languages: ['Multiple languages'],
    url: 'https://poetryafrica.ukzn.ac.za/digital-map/',
  },
];
