'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useConvexAuth, usePaginatedQuery } from 'convex/react';
import { ArrowRight, Database, Languages } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { isDemoMode } from '@/lib/appMode';
import { getProductLanguage } from '@/lib/productLanguages';
import { useDemoEcosystem } from '@/demo/ecosystem/store';
import { ChangaQueryBoundary, changaLanguageName } from './ChangaPilotView';

function datasetLanguageName(code: string) {
  return getProductLanguage(code)?.name ?? changaLanguageName(code);
}

type Dataset = {
  id: string;
  name: string;
  version: string;
  languages: string[];
  count?: number;
  createdAt?: number;
};

type LibraryRecord = {
  id: string;
  language: string;
  type: string;
  source?: string;
  text?: string;
  transcript?: string;
  context?: string;
  license?: string;
};

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/50 p-6 text-sm leading-relaxed text-muted-foreground">
      {children}
    </div>
  );
}

function RecordList({ records }: { records: LibraryRecord[] }) {
  return (
    <div className="space-y-3">
      {records.map((record) => (
        <article
          key={record.id}
          className="min-w-0 space-y-3 rounded-xl border border-border bg-background p-4 [overflow-wrap:anywhere]"
        >
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
            <span>{record.language}</span>
            <span>{record.type.replaceAll('_', ' ')}</span>
            {record.license && <span>License: {record.license}</span>}
          </p>
          {[
            ['Source', record.source],
            ['Contribution', record.text],
            ['Transcript', record.transcript],
            ['Context', record.context],
          ].map(([label, value]) =>
            value ? (
              <div key={label}>
                <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{value}</p>
              </div>
            ) : null
          )}
          {!record.source && !record.text && !record.transcript && !record.context && (
            <p className="text-sm text-muted-foreground">This record has no text preview.</p>
          )}
        </article>
      ))}
    </div>
  );
}

function DatasetCards({
  datasets,
  search,
  onOpen,
  moreAvailable = false,
}: {
  datasets: Dataset[];
  search: string;
  onOpen: (id: string) => void;
  moreAvailable?: boolean;
}) {
  const matches = datasets.filter((item) =>
    [item.name, item.version, ...item.languages].join(' ').toLocaleLowerCase().includes(search)
  );
  return matches.length ? (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {matches.map((item) => (
        <article
          key={item.id}
          className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary-ink">
              <Database className="size-5" aria-hidden="true" />
            </span>
            <span className="text-xs text-muted-foreground">
              {isDemoMode ? 'Sample dataset' : 'Public release'}
            </span>
          </div>
          <h3 className="font-editorial text-2xl leading-tight tracking-tight [overflow-wrap:anywhere]">
            {item.name}
          </h3>
          <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Languages className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{' '}
            {item.languages.join(' · ')}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {item.version}
            {item.count !== undefined &&
              ` · ${item.count} ${item.count === 1 ? 'record' : 'records'}`}
          </p>
          {item.createdAt !== undefined && (
            <p className="mt-2 text-xs text-muted-foreground">
              Released{' '}
              {new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(
                item.createdAt
              )}
            </p>
          )}
          <div className="mt-auto pt-6">
            <Button
              variant="outline"
              className="min-h-11 w-full justify-between"
              onClick={() => onOpen(item.id)}
              aria-label={`View records in ${item.name}`}
            >
              View records <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </article>
      ))}
    </div>
  ) : (
    <Notice>
      {search
        ? 'No loaded datasets match your search.'
        : moreAvailable
          ? 'No public datasets on the pages loaded so far. Load more to continue exploring.'
          : 'No publicly released datasets yet. Community contributions will appear here once they are reviewed and released.'}
    </Notice>
  );
}

function DatasetDialog({
  dataset,
  onClose,
  children,
}: {
  dataset: Dataset | undefined;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={Boolean(dataset)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="font-editorial text-3xl">{dataset?.name}</DialogTitle>
          <DialogDescription>
            {isDemoMode
              ? 'Approved sample contributions from this browser.'
              : 'Records shared by contributors for public release. Availability follows their current consent.'}
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function DemoDatasets({ search }: { search: string }) {
  const { contributions } = useDemoEcosystem();
  const [selected, setSelected] = useState<string>();
  const approved = contributions.filter((item) => item.status === 'Approved');
  const datasets: Dataset[] = [...new Set(approved.map((item) => item.language))].map(
    (language) => ({
      id: language,
      name: `${language} community collection`,
      version: 'Demo collection',
      languages: [language],
      count: approved.filter((item) => item.language === language).length,
    })
  );
  const dataset = datasets.find((item) => item.id === selected);
  const records = approved
    .filter((item) => item.language === selected)
    .map((item) => ({
      id: item.id,
      language: item.language,
      type: item.type,
      source: item.title,
      text: item.text,
    }));
  return (
    <>
      <p className="text-xs text-muted-foreground">
        Sample datasets · Built from approved demo contributions.
      </p>
      <DatasetCards datasets={datasets} search={search} onOpen={setSelected} />
      <DatasetDialog dataset={dataset} onClose={() => setSelected(undefined)}>
        <RecordList records={records} />
      </DatasetDialog>
    </>
  );
}

function ConnectedRecords({ releaseId }: { releaseId: Id<'changaDatasetReleases'> }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.changa.library.listDatasetExamples,
    { releaseId },
    { initialNumItems: 12 }
  );
  if (status === 'LoadingFirstPage') return <p role="status">Loading records…</p>;
  return (
    <>
      <RecordList
        records={results.map((item) => ({
          id: item._id,
          language: datasetLanguageName(item.languageCode),
          type: item.exampleType,
          source: item.sourceText,
          text: item.targetText,
          transcript: item.transcriptText,
          context: item.contextText,
          license: item.license,
        }))}
      />
      {!results.length && (
        <Notice>No public records are available on the pages loaded so far.</Notice>
      )}
      <LoadMore status={status} onClick={() => loadMore(12)} label="Load more records" />
    </>
  );
}

function LoadMore({
  status,
  onClick,
  label,
}: {
  status: string;
  onClick: () => void;
  label: string;
}) {
  if (status === 'Exhausted') return null;
  return (
    <Button
      variant="outline"
      disabled={status !== 'CanLoadMore'}
      onClick={onClick}
      className="min-h-11 self-start"
    >
      {status === 'LoadingMore' ? 'Loading…' : label}
    </Button>
  );
}

function ConnectedDatasets({ search }: { search: string }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.changa.library.listDatasetReleases,
    {},
    { initialNumItems: 12 }
  );
  const [selected, setSelected] = useState<string>();
  // A release can occur on several source pages. Merge its visible languages
  // while retaining one card for each release.
  const merged = new Map<string, Dataset>();
  for (const item of results) {
    const previous = merged.get(item._id);
    merged.set(item._id, {
      id: item._id,
      name: item.name,
      version: item.version,
      createdAt: item.createdAt,
      languages: [
        ...new Set([
          ...(previous?.languages ?? []),
          ...item.languageScope.map(datasetLanguageName),
        ]),
      ],
    });
  }
  const datasets = [...merged.values()];
  const dataset = datasets.find((item) => item.id === selected);
  if (status === 'LoadingFirstPage')
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading community datasets…
      </p>
    );
  return (
    <>
      <DatasetCards
        datasets={datasets}
        search={search}
        onOpen={setSelected}
        moreAvailable={status !== 'Exhausted'}
      />
      {status !== 'Exhausted' && (
        <p className="text-xs text-muted-foreground">
          Search covers the datasets loaded so far. Load more to explore further releases.
        </p>
      )}
      <LoadMore status={status} onClick={() => loadMore(12)} label="Load more datasets" />
      <DatasetDialog dataset={dataset} onClose={() => setSelected(undefined)}>
        {dataset && (
          <DatasetBoundary key={dataset.id}>
            <ConnectedRecords releaseId={dataset.id as Id<'changaDatasetReleases'>} />
          </DatasetBoundary>
        )}
      </DatasetDialog>
    </>
  );
}

function DatasetBoundary({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <ChangaQueryBoundary
      key={attempt}
      fallback={() => (
        <Notice>
          <p role="alert">We couldn’t load the community collection.</p>
          <Button
            variant="outline"
            onClick={() => setAttempt(attempt + 1)}
            className="mt-3 min-h-11"
          >
            Try again
          </Button>
        </Notice>
      )}
    >
      {children}
    </ChangaQueryBoundary>
  );
}

function AccountDatasets({ search }: { search: string }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (isLoading)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Connecting to community datasets…
      </p>
    );
  if (!isAuthenticated)
    return (
      <Notice>
        <p>Sign in to browse community datasets. You can explore the cultural resources below.</p>
        <Button asChild variant="outline" className="mt-3 min-h-11">
          <Link href="/sign-in?redirect_url=%2Fdashboard%2Fmaktaba">Sign in</Link>
        </Button>
      </Notice>
    );
  return (
    <DatasetBoundary>
      <ConnectedDatasets search={search} />
    </DatasetBoundary>
  );
}

export default function MaktabaDatasets({ search }: { search: string }) {
  return (
    <section aria-labelledby="maktaba-datasets-heading" className="space-y-5">
      <div>
        <p className="mb-1 text-xs font-semibold tracking-widest text-primary-ink uppercase">
          Made together
        </p>
        <h2 id="maktaba-datasets-heading" className="font-editorial text-3xl tracking-tight">
          Community datasets
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Language and cultural knowledge contributed by the Changa community, reviewed and shared
          with permission.
        </p>
      </div>
      {isDemoMode ? (
        <DemoDatasets search={search} />
      ) : process.env.NEXT_PUBLIC_CONVEX_URL ? (
        <AccountDatasets search={search} />
      ) : (
        <Notice>
          Community datasets need a connection to Samiati. Explore the cultural collections below
          while they’re unavailable.
        </Notice>
      )}
    </section>
  );
}
