'use client';

import { useSyncExternalStore } from 'react';
import { BookOpen, Lightbulb, MessageCircle, PenLine, Sprout, Users } from 'lucide-react';
import type { Language } from '@/components/chat/LanguageSelector';

type LocalizedPrompt = { title: string; text: string; query: string };
type SuggestionItem = {
  interestTag?: string;
  title: string;
  text: string;
  query: string;
  localized: Record<string, LocalizedPrompt>;
  icon: typeof Lightbulb;
};

const interestPromptMap: Record<string, SuggestionItem> = {
  Culture: {
    interestTag: 'Culture',
    title: 'Explore a proverb',
    text: 'What does “Haraka haraka haina baraka” teach?',
    query:
      'Explain the cultural meaning and everyday use of the proverb "Haraka haraka haina baraka."',
    localized: {
      sw: {
        title: 'Chunguza methali',
        text: 'Maana na matumizi ya “Haraka haraka haina baraka”',
        query: 'Nieleze maana ya kitamaduni na matumizi ya methali "Haraka haraka haina baraka."',
      },
      ki: {
        title: 'Thuthuria thimo',
        text: 'Ũhoro wa thimo ya ũkirĩrĩria',
        query: 'Ndaarĩria gĩtũmi na ũũgĩ wa thimo ya Gĩkũyũ ĩkoniĩ ũkirĩrĩria.',
      },
      luo: {
        title: 'Non ngeche',
        text: 'Puonj mar ngeche e ngima mar pile',
        query: 'Lerona tiend ngeche mar Dholuo mamiyo ji horuok.',
      },
    },
    icon: BookOpen,
  },
  'Everyday learning': {
    interestTag: 'Everyday learning',
    title: 'Make something clear',
    text: 'Explain solar energy simply',
    query: 'Explain how solar energy works in simple terms.',
    localized: {
      sw: {
        title: 'Elewa wazo jipya',
        text: 'Nishati ya jua kwa maneno rahisi',
        query: 'Nieleze jinsi nishati ya jua inavyofanya kazi kwa maneno rahisi.',
      },
      ki: {
        title: 'Menya ũhoro mwerũ',
        text: 'Taarĩria hinya wa riũa na njĩra hũthũ',
        query: 'Ndaarĩria ũrĩa hinya wa riũa ũrutaga wĩra na ciugo hũthũ.',
      },
      luo: {
        title: 'Winj wach manyien',
        text: 'Ler kaka teko mar chieng tiyo',
        query: 'Lerona kaka teko mar chieng tiyo gi weche mayot.',
      },
    },
    icon: Lightbulb,
  },
  Stories: {
    interestTag: 'Stories',
    title: 'Share a story from home',
    text: 'Draft a short family memory to read aloud',
    query: 'Help me shape a short, vivid family memory into a story I can read aloud.',
    localized: {
      sw: {
        title: 'Simulia hadithi ya nyumbani',
        text: 'Andika kumbukumbu fupi ya familia',
        query:
          'Nisaidie kuandika kumbukumbu fupi ya familia kuwa hadithi nzuri ya kusoma kwa sauti.',
      },
      ki: {
        title: 'Heana rũgano rwa mũciĩ',
        text: 'Andĩka rũgano rũkuhĩ rwa famĩlĩ',
        query: 'Ndeithia kwandĩka rũgano rũkuhĩ rwa mũciĩ rwa gũthomera ciana.',
      },
      luo: {
        title: 'Gan sigana mar dala',
        text: 'Ndik sigana machuok mar joot',
        query: 'Konya ndiko sigana machuok mar joot ma anyalo somo ne nyithindo.',
      },
    },
    icon: BookOpen,
  },
  Community: {
    interestTag: 'Community',
    title: 'Welcome your neighbours',
    text: 'Write a warm note for a local gathering',
    query: 'Help me write a warm welcome message for a community event.',
    localized: {
      sw: {
        title: 'Karibisha jamii yako',
        text: 'Andika ujumbe wa hafla ya majirani',
        query: 'Nisaidie kuandika ujumbe wa kuwakaribisha watu kwenye hafla ya jamii.',
      },
      ki: {
        title: 'Nyita ageni ũgeni',
        text: 'Andĩka ndũmĩrĩri ya gĩkũngũĩro kĩa itũũra',
        query: 'Ndeithia kwandĩka ndũmĩrĩri njega ya kũnyita andũ ũgeni gĩkũngũĩro-inĩ.',
      },
      luo: {
        title: 'Rwak jirande maber',
        text: 'Ndik ote mar chokruok mar gweng',
        query: 'Konya ndiko ote maber mar rwako ji e chokruok mar gweng.',
      },
    },
    icon: Users,
  },
  'Language practice': {
    interestTag: 'Language practice',
    title: 'Practise everyday phrases',
    text: 'Compare a proverb and its everyday meaning',
    query: 'Help me practise everyday expressions and a proverb with respectful context.',
    localized: {
      sw: {
        title: 'Mazoezi ya mazungumzo',
        text: 'Linganisha misemo ya kila siku na methali',
        query: 'Nisaidie kufanya mazoezi ya misemo ya kila siku na methali kwa muktadha mzuri.',
      },
      ki: {
        title: 'Ĩruta kwaria o mũthenya',
        text: 'Geria ciugo cia o mũthenya na thimo',
        query: 'Ndeithia kwĩruta ciugo cia kwaria o mũthenya na thimo cia Gĩkũyũ.',
      },
      luo: {
        title: 'Tiegri e wuoyo pile',
        text: 'Puonjri weche mag pile gi ngeche',
        query: 'Konya tiegri e wuoyo pile gi ngeche mag Dholuo.',
      },
    },
    icon: MessageCircle,
  },
};

const suggestions: SuggestionItem[] = [
  {
    title: 'Make something clear',
    text: 'Explain solar energy simply',
    query: 'Explain how solar energy works in simple terms.',
    localized: {
      sw: {
        title: 'Elewa wazo jipya',
        text: 'Nishati ya jua kwa maneno rahisi',
        query: 'Nieleze jinsi nishati ya jua inavyofanya kazi kwa maneno rahisi.',
      },
      ki: {
        title: 'Menya ũhoro mwerũ',
        text: 'Taarĩria hinya wa riũa na njĩra hũthũ',
        query: 'Ndaarĩria ũrĩa hinya wa riũa ũrutaga wĩra na ciugo hũthũ.',
      },
      luo: {
        title: 'Winj wach manyien',
        text: 'Ler kaka teko mar chieng tiyo',
        query: 'Lerona kaka teko mar chieng tiyo gi weche mayot.',
      },
    } as Record<string, { title: string; text: string; query: string }>,
    icon: Lightbulb,
  },
  {
    title: 'Find the right words',
    text: 'Write a welcome for a community event',
    query: 'Help me write a warm welcome message for a community event.',
    localized: {
      sw: {
        title: 'Pata maneno yanayofaa',
        text: 'Karibisha watu kwenye hafla ya jamii',
        query: 'Nisaidie kuandika ujumbe wa kuwakaribisha watu kwenye hafla ya jamii.',
      },
      ki: {
        title: 'Ona ciugo iria ciagĩrĩire',
        text: 'Andĩka ndũmĩrĩri ya kũnyita ageni ũgeni',
        query: 'Ndeithia kwandĩka ndũmĩrĩri njega ya kũnyita andũ ũgeni gĩkũngũĩro-inĩ.',
      },
      luo: {
        title: 'Yud weche mowinjore',
        text: 'Ndik ote mar rwako welo e chokruok',
        query: 'Konya ndiko ote maber mar rwako ji e chokruok mar gweng.',
      },
    } as Record<string, { title: string; text: string; query: string }>,
    icon: PenLine,
  },
  {
    title: 'Explore a possibility',
    text: 'Plan a small kitchen garden',
    query: 'Help me make a practical plan for a small kitchen garden.',
    localized: {
      sw: {
        title: 'Panga hatua inayofuata',
        text: 'Anza bustani ndogo ya mboga',
        query: 'Nisaidie kupanga bustani ndogo ya mboga nyumbani.',
      },
      ki: {
        title: 'Banga ikinya rĩa mbere',
        text: 'Ambĩrĩria mũgũnda mũnini wa nyeni',
        query: 'Ndeithia kũbanga mũgũnda mũnini wa nyeni mũciĩ.',
      },
      luo: {
        title: 'Chan okang maluwo',
        text: 'Chak puodho matin mar alot',
        query: 'Konya chano puodho matin mar alot e dala.',
      },
    } as Record<string, { title: string; text: string; query: string }>,
    icon: Sprout,
  },
];

function readSavedInterestsKey(): string {
  try {
    const raw = localStorage.getItem('samiati:demo:onboarding:v1');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { interests?: unknown };
    if (Array.isArray(parsed.interests)) {
      return parsed.interests
        .filter((item): item is string => typeof item === 'string' && item in interestPromptMap)
        .slice(0, 3)
        .join('|');
    }
  } catch {
    /* ignore unavailable storage */
  }
  return '';
}

function subscribeStorage(callback: () => void) {
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

export default function SuggestionSentences({
  selectedLanguage,
  onSelect,
}: {
  selectedLanguage?: Language;
  onSelect: (query: string) => void;
}) {
  const savedInterestsKey = useSyncExternalStore(subscribeStorage, readSavedInterestsKey, () => '');
  const savedInterests = savedInterestsKey ? savedInterestsKey.split('|') : [];

  const code = selectedLanguage?.code ?? 'en';
  const personalized = savedInterests
    .map((interest) => interestPromptMap[interest])
    .filter(Boolean);
  const activeSuggestions: SuggestionItem[] = [...personalized];
  for (const fallback of suggestions) {
    if (activeSuggestions.length >= 3) break;
    if (!activeSuggestions.some((item) => item.query === fallback.query)) {
      activeSuggestions.push(fallback);
    }
  }

  return (
    <section className="mt-4 w-full" aria-label="Ideas for your first question">
      <div className="flex flex-wrap justify-center gap-2">
        {activeSuggestions.map(({ title, text, query, localized }) => {
          const item = localized[code];
          const displayTitle = item?.title ?? title;
          const displayText = item?.text ?? text;
          const displayQuery = item?.query ?? query;
          return (
            <button
              key={title}
              lang={item ? code : 'en'}
              type="button"
              title={displayText}
              aria-label={`${displayTitle}: ${displayText}`}
              onClick={() => onSelect(displayQuery)}
              className="min-h-11 max-w-full rounded-full border border-border/60 px-4 py-2 text-center text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {displayTitle}
            </button>
          );
        })}
      </div>
    </section>
  );
}
