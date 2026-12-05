import { v } from 'convex/values';
import { query } from '../_generated/server';
import { requireBetaSurface } from '../lib/capabilities';

// A small editorial shelf of verified author or publisher pages, not a public
// write surface and not a directory of assumed newsletter accounts.
export const WRITERS = [
  {
    _id: 'nanjala-nyabola',
    name: 'Nanjala Nyabola',
    bio: 'Kenyan writer on politics, technology, and justice.',
    topics: ['Politics', 'Technology', 'Justice'],
    platform: 'Author site',
    externalUrl: 'https://www.nanjalawrites.com/',
  },
  {
    _id: 'patrick-gathara',
    name: 'Patrick Gathara',
    bio: 'Kenyan journalist, political cartoonist, and columnist.',
    topics: ['Satire', 'Media', 'Politics'],
    platform: 'Writing archive',
    externalUrl: 'https://gathara.com/writing/',
  },
  {
    _id: 'wandia-njoya',
    name: 'Wandia Njoya',
    bio: 'Kenyan educator and essayist writing on culture, arts, and public life.',
    topics: ['Culture', 'Education', 'Ideas'],
    platform: 'The Elephant',
    externalUrl: 'https://www.theelephant.info/author/wnjoya/',
  },
  {
    _id: 'sisonke-msimang',
    name: 'Sisonke Msimang',
    bio: 'South African essayist on race, gender, memory, and belonging.',
    topics: ['Identity', 'Culture', 'Diaspora'],
    platform: 'Author site',
    externalUrl: 'https://www.sisonkemsimang.com/',
  },
  {
    _id: 'yvonne-owuor',
    name: 'Yvonne Adhiambo Owuor',
    bio: 'Kenyan author of Dust and The Dragonfly Sea.',
    topics: ['Fiction', 'History', 'Literature'],
    platform: 'Granta',
    externalUrl: 'https://granta.com/contributor/yvonne-adhiambo-owuor/',
  },
  {
    _id: 'kola-tubosun',
    name: 'Kọ́lá Túbọ̀sún',
    bio: 'Nigerian poet, linguist, translator, and publisher.',
    topics: ['Language', 'Translation', 'Poetry'],
    platform: 'Publications',
    externalUrl: 'https://kolatubosun.com/other-work.html',
  },
];

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: (_ctx, args) => {
    requireBetaSurface('discover');
    const limit =
      args.limit !== undefined && Number.isFinite(args.limit)
        ? Math.min(WRITERS.length, Math.max(1, Math.floor(args.limit)))
        : WRITERS.length;
    return WRITERS.slice(0, limit);
  },
});
