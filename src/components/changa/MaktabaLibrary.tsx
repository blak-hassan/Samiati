'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { isBetaSurfaceDeferred } from '../../../config/betaScope';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  WorkspaceHeading,
  WorkspaceShell,
  WorkspaceTopLinks,
} from '@/components/shared/WorkspaceShell';
import { isDemoMode } from '@/lib/appMode';
import {
  MAKTABA_LANGUAGES,
  MAKTABA_SEARCH_LIMIT,
  maktabaHref,
  readMaktabaLocation,
  type MaktabaLocation,
} from '@/lib/maktabaLocation';
import { maktabaSearchText } from '@/lib/maktabaLanguages';
import { MAKTABA_RESOURCES, MAKTABA_RESOURCE_CATEGORIES } from '@/lib/maktabaResources';
import { cn } from '@/lib/utils';
import { ChangaPilotHeader } from './ChangaPilotView';
import { ChangaSectionNav } from './ChangaSectionNav';
import { MaktabaCard, MaktabaNotice } from './MaktabaCard';
import MaktabaDatasets from './MaktabaDatasets';

const datasetHistoryKey = 'samiatiMaktabaDatasetOverlay';
const description = 'Browse community datasets and African cultural resources.';
const collections = [
  { id: 'all', label: 'All collections' },
  { id: 'datasets', label: 'Community datasets' },
  { id: 'resources', label: 'Cultural resources' },
] as const;
const initial: MaktabaLocation = {
  category: 'all',
  search: '',
  language: 'all',
  dataset: undefined,
};
const selectClass =
  'min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

export default function MaktabaLibrary({
  initialLocation = initial,
}: {
  initialLocation?: MaktabaLocation;
}) {
  const [location, setLocation] = useState(initialLocation);
  const { category, search, language, dataset } = location;
  const closingDataset = useRef(false);

  useEffect(() => {
    const restoreLocation = () => {
      closingDataset.current = false;
      setLocation(readMaktabaLocation(new URLSearchParams(window.location.search)));
    };
    window.addEventListener('popstate', restoreLocation);
    return () => window.removeEventListener('popstate', restoreLocation);
  }, []);

  function update(patch: Partial<MaktabaLocation>) {
    const next = { ...location, ...patch };
    setLocation(next);
    const href = maktabaHref(next);
    if (href !== window.location.pathname + window.location.search)
      window.history.replaceState(null, '', href);
  }

  function selectDataset(id: string | undefined) {
    if (id === dataset || closingDataset.current) return;
    const next = { ...location, dataset: id };
    const href = maktabaHref(next);
    if (id && !dataset) {
      // A dataset opened from the catalogue is a dismissible history entry, not a page exit.
      window.history.pushState({ [datasetHistoryKey]: true }, '', href);
    } else if (!id && window.history.state?.[datasetHistoryKey] === true) {
      closingDataset.current = true;
      window.history.back();
      // Let popstate close the dialog; otherwise a fast reopen could add a second overlay.
      return;
    } else {
      // A pasted or signed-in return link has no catalogue entry to go back to.
      window.history.replaceState(null, '', href);
    }
    setLocation(next);
  }

  const activeCollection = category === 'all' || category === 'datasets' ? category : 'resources';
  const selectedType = activeCollection !== 'resources' ? 'resources' : category;
  const query = maktabaSearchText(search);
  const resources = MAKTABA_RESOURCES.filter(
    (item) =>
      (category === 'all' || category === 'resources' || item.category === category) &&
      (language === 'all' || item.languages.includes(language)) &&
      (!query ||
        maktabaSearchText(
          [item.title, item.description, item.publisher, item.region, ...item.languages].join(' ')
        ).includes(query))
  );
  const changaAvailable = isDemoMode || !isBetaSurfaceDeferred('changa');

  return (
    <WorkspaceShell>
      {isDemoMode && <WorkspaceTopLinks />}
      <ChangaSectionNav pathname="/dashboard/maktaba" />
      {isDemoMode ? (
        <WorkspaceHeading title="Maktaba" description={description} />
      ) : (
        <ChangaPilotHeader title="Maktaba" description={description} backHref="/dashboard" />
      )}

      <section aria-label="Find library content" className="space-y-3">
        <div className="relative">
          <label className="sr-only" htmlFor="maktaba-search">
            Search Maktaba
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted-foreground"
          />
          <Input
            id="maktaba-search"
            type="search"
            value={search}
            maxLength={MAKTABA_SEARCH_LIMIT}
            onChange={(event) => update({ search: event.target.value })}
            placeholder="Search titles, languages, or collections"
            className="min-h-11 pl-10"
          />
        </div>
        <div role="group" aria-label="Collections" className="flex flex-wrap gap-2">
          {collections.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === activeCollection}
              onClick={() => update({ category: id, dataset: undefined })}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                id === activeCollection
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label
            className="grid min-w-0 flex-[1_1_8rem] max-w-64 gap-1 text-sm font-medium"
            htmlFor="maktaba-language"
          >
            Language
            <select
              id="maktaba-language"
              value={language}
              className={selectClass}
              onChange={(event) => update({ language: event.target.value })}
            >
              <option value="all">All languages</option>
              {MAKTABA_LANGUAGES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          {activeCollection !== 'datasets' && (
            <label
              className="grid min-w-0 flex-[1_1_8rem] max-w-64 gap-1 text-sm font-medium"
              htmlFor="maktaba-type"
            >
              Resource type
              <select
                id="maktaba-type"
                value={selectedType}
                className={selectClass}
                onChange={(event) => {
                  const type = MAKTABA_RESOURCE_CATEGORIES.find(
                    ({ id }) => id === event.target.value
                  );
                  update({ category: type?.id ?? activeCollection, dataset: undefined });
                }}
              >
                <option value="resources">All resource types</option>
                {MAKTABA_RESOURCE_CATEGORIES.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(search || language !== 'all' || category !== 'all') && (
            <Button variant="ghost" onClick={() => update(initial)} className="min-h-11">
              Clear filters
            </Button>
          )}
        </div>
      </section>

      {activeCollection !== 'resources' && (
        <MaktabaDatasets
          search={search.trim()}
          language={language}
          selectedDataset={dataset}
          onSelectDataset={selectDataset}
          returnHref={maktabaHref(location)}
        />
      )}

      {activeCollection !== 'datasets' && (
        <section aria-labelledby="maktaba-resources-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="maktaba-resources-heading" className="font-display text-xl font-semibold">
              Cultural resources
            </h2>
            <p role="status" className="text-sm text-muted-foreground">
              {resources.length} {resources.length === 1 ? 'resource' : 'resources'}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Collections from publishers, archives, and cultural institutions. Check each publisher
            for access and reuse terms.
          </p>
          {resources.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {resources.map((item) => (
                <MaktabaCard
                  key={item.id}
                  title={item.title}
                  type={MAKTABA_RESOURCE_CATEGORIES.find(({ id }) => id === item.category)!.label}
                  source={`${item.publisher} · ${item.region}`}
                  languages={item.languages}
                  detail={item.description}
                  action={
                    <Button asChild variant="outline" className="min-h-11">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open publisher for ${item.title} (new tab)`}
                      >
                        Open publisher <ArrowUpRight aria-hidden="true" />
                      </a>
                    </Button>
                  }
                />
              ))}
            </div>
          ) : (
            <MaktabaNotice>
              No cultural resources match these filters. Try another search or language.
            </MaktabaNotice>
          )}
        </section>
      )}

      <aside className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">
          Share a word, expression, or story through Changa.
        </p>
        <Button asChild variant="outline" className="min-h-11">
          <Link href={changaAvailable ? '/dashboard/changa' : '/waitlist'}>
            {changaAvailable ? 'Contribute to Changa' : 'Join the Changa waitlist'}
          </Link>
        </Button>
      </aside>
    </WorkspaceShell>
  );
}
