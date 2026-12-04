'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Database,
  Feather,
  Footprints,
  Globe2,
  LibraryBig,
  Music2,
  Search,
  Sparkles,
} from 'lucide-react';
import { isBetaSurfaceDeferred } from '../../../config/betaScope';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WorkspaceShell } from '@/components/shared/WorkspaceShell';
import { isDemoMode } from '@/lib/appMode';
import {
  MAKTABA_RESOURCES,
  MAKTABA_RESOURCE_CATEGORIES,
  type MaktabaResourceCategory,
} from '@/lib/maktabaResources';
import { PRODUCT_LANGUAGES } from '@/lib/productLanguages';
import { cn } from '@/lib/utils';
import { ChangaSectionNav } from './ChangaSectionNav';
import MaktabaDatasets from './MaktabaDatasets';

type Category = 'all' | 'datasets' | MaktabaResourceCategory;
const VALID_CATEGORIES = new Set<string>([
  'all',
  'datasets',
  ...MAKTABA_RESOURCE_CATEGORIES.map((item) => item.id),
]);
const categoryIcons = {
  books: BookOpen,
  myths: Sparkles,
  songs: Music2,
  dances: Footprints,
  poems: Feather,
};
const libraryLanguages = [
  ...new Set([
    ...MAKTABA_RESOURCES.flatMap((item) => item.languages),
    ...PRODUCT_LANGUAGES.map((item) => item.name),
    'Sheng',
    'English',
  ]),
].sort();

function readInitialMaktabaParams(): {
  category: Category;
  search: string;
  language: string;
  dataset: string | undefined;
} {
  if (typeof window === 'undefined') {
    return { category: 'all', search: '', language: 'all', dataset: undefined };
  }
  const params = new URLSearchParams(window.location.search);
  const rawCategory = params.get('category') ?? 'all';
  const rawLanguage = params.get('language') ?? 'all';
  const rawDataset = params.get('dataset') ?? undefined;
  return {
    category: VALID_CATEGORIES.has(rawCategory) ? (rawCategory as Category) : 'all',
    search: params.get('q') ?? '',
    language:
      rawLanguage === 'all' || libraryLanguages.includes(rawLanguage) ? rawLanguage : 'all',
    dataset: rawDataset?.trim() || undefined,
  };
}

export function LibraryNotice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/50 p-6 text-sm leading-relaxed text-muted-foreground">
      {children}
    </div>
  );
}

export default function MaktabaLibrary() {
  const [initial] = useState(readInitialMaktabaParams);
  const [category, setCategory] = useState<Category>(initial.category);
  const [search, setSearch] = useState(initial.search);
  const [language, setLanguage] = useState(initial.language);
  const [selectedDataset, setSelectedDataset] = useState<string | undefined>(initial.dataset);
  const query = search.trim().toLocaleLowerCase();
  const changaAvailable = isDemoMode || !isBetaSurfaceDeferred('changa');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (category !== 'all') url.searchParams.set('category', category);
    else url.searchParams.delete('category');
    if (language !== 'all') url.searchParams.set('language', language);
    else url.searchParams.delete('language');
    if (search.trim()) url.searchParams.set('q', search.trim());
    else url.searchParams.delete('q');
    if (selectedDataset) url.searchParams.set('dataset', selectedDataset);
    else url.searchParams.delete('dataset');
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(null, '', next);
  }, [category, language, search, selectedDataset]);

  const resources = MAKTABA_RESOURCES.filter(
    (item) =>
      (category === 'all' || category === item.category) &&
      (language === 'all' || item.languages.includes(language)) &&
      (!query ||
        [item.title, item.description, item.publisher, item.region, ...item.languages]
          .join(' ')
          .toLocaleLowerCase()
          .includes(query))
  );
  const showDatasets = category === 'all' || category === 'datasets';
  const showResources = category !== 'datasets';

  function resetFilters() {
    setCategory('all');
    setSearch('');
    setLanguage('all');
  }

  return (
    <WorkspaceShell contentClassName="max-w-6xl space-y-8">
      <div className="space-y-3">
        <Button asChild variant="ghost" className="-ml-3 min-h-11 text-muted-foreground">
          <Link href="/dashboard">
            <ArrowLeft aria-hidden="true" /> Back to Samiati
          </Link>
        </Button>
        <ChangaSectionNav pathname="/dashboard/maktaba" />
      </div>

      <header className="relative isolate overflow-hidden rounded-3xl border border-primary/20 bg-linear-to-br from-primary/10 via-card to-card px-6 py-8 sm:px-10 sm:py-10">
        <div className="grid items-center gap-8 md:grid-cols-[1fr_220px]">
          <div>
            <p className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-primary-ink uppercase">
              <LibraryBig className="size-4" aria-hidden="true" /> The Changa library
            </p>
            <h1 className="font-editorial text-6xl leading-none tracking-tight sm:text-7xl">
              Maktaba<span className="text-primary-ink">.</span>
            </h1>
            <p className="mt-4 font-editorial text-2xl tracking-tight sm:text-3xl">
              A home for what we know.
            </p>
            <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
              Community-built datasets. Stories passed down. Songs, dance, and words that carry a
              continent. Explore African knowledge, and the people keeping it alive.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Database className="size-4 text-primary-ink" aria-hidden="true" /> From our
                community
              </span>
              <span className="flex items-center gap-1.5">
                <Globe2 className="size-4 text-primary-ink" aria-hidden="true" /> Across Africa
              </span>
            </div>
          </div>
          <div aria-hidden="true" className="hidden self-end md:block">
            <div className="flex h-48 items-end justify-center gap-2 border-b-4 border-primary/30 pb-1">
              <div className="flex h-36 w-12 items-center justify-center rounded-t-md border border-primary/20 bg-primary/15 font-editorial text-lg [writing-mode:vertical-rl]">
                Words
              </div>
              <div className="flex h-44 w-14 items-center justify-center rounded-t-md bg-primary text-xl text-primary-foreground [writing-mode:vertical-rl]">
                <span className="font-editorial">Stories</span>
              </div>
              <div className="ml-2 flex h-40 w-12 -rotate-12 items-center justify-center rounded-t-md border border-foreground/15 bg-foreground/10 font-editorial text-lg [writing-mode:vertical-rl]">
                Voices
              </div>
            </div>
            <p className="mt-4 text-center text-xs tracking-widest text-muted-foreground uppercase">
              Kept. Shared. Remembered.
            </p>
          </div>
        </div>
      </header>

      <section aria-label="Browse the library" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <label htmlFor="maktaba-search" className="sr-only">
              Search Maktaba
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 left-4 size-4 text-muted-foreground"
            />
            <Input
              id="maktaba-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find a dataset, a story, a song…"
              className="h-12 bg-card pl-11"
            />
          </div>
          <label className="sr-only" htmlFor="maktaba-language">
            Library language
          </label>
          <select
            id="maktaba-language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className="min-h-12 rounded-xl border border-input bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:max-w-56"
          >
            <option value="all">All languages</option>
            {libraryLanguages.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div role="group" aria-label="Library categories" className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Everything', icon: LibraryBig },
            { id: 'datasets', label: 'Datasets', icon: Database },
            ...MAKTABA_RESOURCE_CATEGORIES.map((item) => ({
              ...item,
              icon: categoryIcons[item.id],
            })),
          ].map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              aria-pressed={category === id}
              onClick={() => setCategory(id as Category)}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                category === id
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
              )}
            >
              <Icon className="size-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        {(search || language !== 'all' || category !== 'all') && (
          <Button variant="ghost" onClick={resetFilters} className="min-h-11">
            Clear filters
          </Button>
        )}
      </section>

      {showDatasets && (
        <MaktabaDatasets
          search={query}
          language={language}
          selectedDataset={selectedDataset}
          onSelectDataset={setSelectedDataset}
        />
      )}

      {showResources && (
        <section aria-labelledby="maktaba-resources-heading" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2 border-t border-border pt-7">
            <div>
              <p className="mb-1 text-xs font-semibold tracking-widest text-primary-ink uppercase">
                Beyond our shelves
              </p>
              <h2 id="maktaba-resources-heading" className="font-editorial text-3xl tracking-tight">
                Explore African culture
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                A handpicked collection from storytellers, archives, and cultural institutions.
              </p>
            </div>
            <p role="status" className="text-xs text-muted-foreground">
              {resources.length} {resources.length === 1 ? 'resource' : 'resources'}
            </p>
          </div>
          {resources.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {resources.map((item) => {
                const Icon = categoryIcons[item.category];
                const label = MAKTABA_RESOURCE_CATEGORIES.find(
                  (category) => category.id === item.category
                )?.label;
                return (
                  <article
                    key={item.id}
                    className="group flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
                  >
                    <div className="mb-5 flex items-center justify-between gap-3">
                      <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary-ink">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">{label}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{item.region}</p>
                    <h3 className="mt-1 font-editorial text-2xl leading-tight tracking-tight">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-sm hover:text-primary-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {item.title}
                        <ArrowUpRight className="ml-1 inline size-4" aria-hidden="true" />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </h3>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                    <div className="mt-5 border-t border-border/70 pt-4 text-xs leading-relaxed text-muted-foreground">
                      <p className="font-medium text-foreground">{item.publisher}</p>
                      <p className="mt-1">{item.languages.join(' · ')}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <LibraryNotice>
              No cultural resources match these filters. Try another word or language.
            </LibraryNotice>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            These links open the original collections. Access and reuse terms are set by each
            publisher.
          </p>
        </section>
      )}

      <aside className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-primary/20 bg-primary/5 p-6">
        <div>
          <h2 className="font-editorial text-2xl tracking-tight">
            Tomorrow’s knowledge starts with you.
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Share the expressions, stories, and everyday language that only your community can tell.
          </p>
        </div>
        <Button asChild className="min-h-11">
          <Link href={changaAvailable ? '/dashboard/changa' : '/waitlist'}>
            {changaAvailable ? 'Contribute to Changa' : 'Join the Changa waitlist'}{' '}
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      </aside>
      {isDemoMode && (
        <p className="text-xs text-muted-foreground">
          Demo datasets use sample contributions saved in this browser. Cultural resource links are
          real.
        </p>
      )}
    </WorkspaceShell>
  );
}
