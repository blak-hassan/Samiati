'use client';

import { ArrowUpRight, Lightbulb, PenLine, Sprout } from 'lucide-react';
import type { Language } from '@/components/chat/LanguageSelector';

const suggestions = [
  {
    title: 'Make something clear',
    text: 'Explain solar energy simply',
    swTitle: 'Elewa wazo jipya',
    swText: 'Nishati ya jua kwa maneno rahisi',
    query: 'Explain how solar energy works in simple terms.',
    swQuery: 'Nieleze jinsi nishati ya jua inavyofanya kazi kwa maneno rahisi.',
    icon: Lightbulb,
  },
  {
    title: 'Find the right words',
    text: 'Write a welcome for a community event',
    swTitle: 'Pata maneno yanayofaa',
    swText: 'Karibisha watu kwenye hafla ya jamii',
    query: 'Help me write a warm welcome message for a community event.',
    swQuery: 'Nisaidie kuandika ujumbe wa kuwakaribisha watu kwenye hafla ya jamii.',
    icon: PenLine,
  },
  {
    title: 'Explore a possibility',
    text: 'Plan a small kitchen garden',
    swTitle: 'Panga hatua inayofuata',
    swText: 'Anza bustani ndogo ya mboga',
    query: 'Help me make a practical plan for a small kitchen garden.',
    swQuery: 'Nisaidie kupanga bustani ndogo ya mboga nyumbani.',
    icon: Sprout,
  },
];

export default function SuggestionSentences({
  selectedLanguage,
  onSelect,
}: {
  selectedLanguage?: Language;
  onSelect: (query: string) => void;
}) {
  return (
    <section className="mt-6 w-full" aria-label="Ideas for your first question">
      <div className="mb-3 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>Need a starting point?</span>
        <span>
          {selectedLanguage?.code === 'sw' ? 'Prompts in Kiswahili' : 'Example prompts in English'}
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {suggestions.map(({ title, text, swTitle, swText, query, swQuery, icon: Icon }) => (
          <button
            key={title}
            lang={selectedLanguage?.code === 'sw' ? 'sw' : 'en'}
            type="button"
            onClick={() => onSelect(selectedLanguage?.code === 'sw' ? swQuery : query)}
            className="group flex min-h-16 items-start gap-3 rounded-2xl border border-border/60 bg-card/40 p-3 text-left transition-colors hover:border-primary/40 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-28 sm:p-4"
          >
            <Icon className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {selectedLanguage?.code === 'sw' ? swTitle : title}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {selectedLanguage?.code === 'sw' ? swText : text}
              </span>
            </span>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        ))}
      </div>
      {selectedLanguage && (
        <p className="mt-3 hidden text-xs leading-relaxed text-muted-foreground sm:block">
          You can also write your own question in {selectedLanguage.name}.
        </p>
      )}
    </section>
  );
}
