'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useConvexAuth, usePaginatedQuery, useQuery } from 'convex/react';
import { ArrowRight, Check, Copy, Database, Download, Languages, Search } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

function buildCitation(record: LibraryRecord, dataset?: Dataset) {
  const parts = [
    record.source ? `Source: ${record.source}` : null,
    record.text ? `Contribution: ${record.text}` : null,
    record.transcript ? `Transcript: ${record.transcript}` : null,
    record.context ? `Context: ${record.context}` : null,
    dataset ? `Dataset: ${dataset.name} (${dataset.version})` : null,
    `Language: ${record.language}`,
    record.license ? `License: ${record.license}` : null,
  ].filter(Boolean);
  return parts.join('\n');
}

function downloadJsonl(records: LibraryRecord[], dataset?: Dataset) {
  const lines = records.map((record) =>
    JSON.stringify({
      dataset: dataset?.name,
      version: dataset?.version,
      id: record.id,
      language: record.language,
      type: record.type,
      source: record.source,
      text: record.text,
      transcript: record.transcript,
      context: record.context,
      license: record.license,
    })
  );
  const blob = new Blob([`${lines.join('\n')}\n`], { type: 'application/x-ndjson;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const slug = (dataset?.name ?? 'maktaba-dataset')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  anchor.href = url;
  anchor.download = `${slug || 'maktaba-dataset'}.jsonl`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function RecordList({ records, dataset }: { records: LibraryRecord[]; dataset?: Dataset }) {
  const [filter, setFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const query = filter.trim().toLocaleLowerCase();
  const visibleRecords = records.filter(
    (record) =>
      !query ||
      [
        record.language,
        record.type,
        record.source,
        record.text,
        record.transcript,
        record.context,
        record.license,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase()
        .includes(query)
  );

  async function copyRecordCitation(record: LibraryRecord) {
    try {
      await navigator.clipboard?.writeText(buildCitation(record, dataset));
      setCopiedId(record.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === record.id ? null : current));
      }, 2000);
    } catch {
      setCopiedId(null);
    }
  }

  return (
    <div className="space-y-4">
      {records.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Filter loaded records"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter loaded records…"
              className="min-h-11 pl-10"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0"
            disabled={visibleRecords.length === 0}
            onClick={() => downloadJsonl(visibleRecords, dataset)}
          >
            <Download className="size-4" aria-hidden="true" />
            Download JSONL ({visibleRecords.length})
          </Button>
        </div>
      )}
      {records.length > 0 && visibleRecords.length === 0 ? (
        <Notice>No loaded records match your filter.</Notice>
      ) : (
        <div className="space-y-3">
          {visibleRecords.map((record) => (
            <article
              key={record.id}
              className="min-w-0 space-y-3 rounded-xl border border-border bg-background p-4 [overflow-wrap:anywhere]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
                  <span>{record.language}</span>
                  <span>{record.type.replaceAll('_', ' ')}</span>
                  {record.license && <span>License: {record.license}</span>}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-xs text-muted-foreground"
                  onClick={() => void copyRecordCitation(record)}
                  aria-label={`Copy citation for record ${record.id}`}
                >
                  {copiedId === record.id ? (
                    <>
                      <Check className="size-3.5" aria-hidden="true" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" aria-hidden="true" /> Copy citation
                    </>
                  )}
                </Button>
              </div>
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
      )}
    </div>
  );
}

function DatasetCards({
  datasets,
  search,
  language,
  onOpen,
  moreAvailable = false,
  onLoadMore,
}: {
  datasets: Dataset[];
  search: string;
  language?: string;
  onOpen: (id: string, trigger?: HTMLButtonElement | null) => void;
  moreAvailable?: boolean;
  onLoadMore?: () => void;
}) {
  const activeLanguage = language && language !== 'all' ? language.toLocaleLowerCase() : '';
  const matches = datasets.filter((item) => {
    const matchesSearch =
      !search ||
      [item.name, item.version, ...item.languages].join(' ').toLocaleLowerCase().includes(search);
    const matchesLanguage =
      !activeLanguage ||
      item.languages.some((itemLang) => itemLang.toLocaleLowerCase() === activeLanguage);
    return matchesSearch && matchesLanguage;
  });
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
              onClick={(event) => onOpen(item.id, event.currentTarget)}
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
      <p>
        {search || activeLanguage
          ? 'No loaded datasets match your search or language filter.'
          : moreAvailable
            ? 'No public datasets on the pages loaded so far. Load more to continue exploring.'
            : 'No publicly released datasets yet. Community contributions will appear here once they are reviewed and released.'}
      </p>
      {moreAvailable && onLoadMore && (search || activeLanguage) && (
        <Button variant="outline" onClick={onLoadMore} className="mt-3 min-h-11">
          Search more releases
        </Button>
      )}
    </Notice>
  );
}

function DatasetDialog({
  dataset,
  onClose,
  returnFocusTo,
  children,
}: {
  dataset: Dataset | undefined;
  onClose: () => void;
  returnFocusTo: React.RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={Boolean(dataset)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl"
        onCloseAutoFocus={(event) => {
          const trigger = returnFocusTo.current;
          if (trigger && document.contains(trigger)) {
            event.preventDefault();
            trigger.focus();
          }
        }}
      >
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

function DemoDatasets({
  search,
  language,
  selected,
  onSelect,
}: {
  search: string;
  language?: string;
  selected?: string;
  onSelect: (id: string | undefined) => void;
}) {
  const { contributions } = useDemoEcosystem();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const approved = contributions.filter((item) => item.status === 'Approved' && !item.recordingMode);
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
  const handleOpen = (id: string, trigger?: HTMLButtonElement | null) => {
    triggerRef.current = trigger ?? null;
    onSelect(id);
  };
  return (
    <>
      <p className="text-xs text-muted-foreground">
        Sample datasets · Built from approved demo contributions.
      </p>
      <DatasetCards datasets={datasets} search={search} language={language} onOpen={handleOpen} />
      <DatasetDialog
        dataset={dataset}
        returnFocusTo={triggerRef}
        onClose={() => onSelect(undefined)}
      >
        <RecordList records={records} dataset={dataset} />
      </DatasetDialog>
    </>
  );
}

function ConnectedRecords({
  releaseId,
  dataset,
}: {
  releaseId: Id<'changaDatasetReleases'>;
  dataset: Dataset;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.changa.library.listDatasetExamples,
    { releaseId },
    { initialNumItems: 12 }
  );
  if (status === 'LoadingFirstPage') return <p role="status">Loading records…</p>;
  return (
    <>
      <RecordList
        dataset={dataset}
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

function ConnectedDatasets({
  search,
  language,
  selected,
  onSelect,
}: {
  search: string;
  language?: string;
  selected?: string;
  onSelect: (id: string | undefined) => void;
}) {
  const availability = useQuery(api.changa.library.getLibraryAvailability, {});
  const releaseDisabled = availability?.datasetReleaseEnabled === false;
  const { results, status, loadMore } = usePaginatedQuery(
    api.changa.library.listDatasetReleases,
    releaseDisabled ? 'skip' : {},
    { initialNumItems: 12 }
  );
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const autoScanRef = useRef<{ key: string; pages: number }>({ key: '', pages: 0 });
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
  const activeLanguage = language && language !== 'all' ? language.toLocaleLowerCase() : '';
  const hasFilter = Boolean(search || activeLanguage);
  const hasVisibleMatch = datasets.some((item) => {
    const matchesSearch =
      !search ||
      [item.name, item.version, ...item.languages].join(' ').toLocaleLowerCase().includes(search);
    const matchesLanguage =
      !activeLanguage ||
      item.languages.some((itemLang) => itemLang.toLocaleLowerCase() === activeLanguage);
    return matchesSearch && matchesLanguage;
  });
  const filterKey = `${search}|${activeLanguage}`;

  useEffect(() => {
    if (releaseDisabled || !hasFilter || hasVisibleMatch || status !== 'CanLoadMore') return;
    if (autoScanRef.current.key !== filterKey) {
      autoScanRef.current = { key: filterKey, pages: 0 };
    }
    if (autoScanRef.current.pages >= 3) return;
    autoScanRef.current.pages += 1;
    loadMore(12);
  }, [filterKey, hasFilter, hasVisibleMatch, loadMore, releaseDisabled, status]);

  if (releaseDisabled) {
    return (
      <Notice>
        Community dataset releases are not enabled in this environment yet. You can still explore
        the cultural collections below.
      </Notice>
    );
  }
  const dataset = datasets.find((item) => item.id === selected);
  const handleOpen = (id: string, trigger?: HTMLButtonElement | null) => {
    triggerRef.current = trigger ?? null;
    onSelect(id);
  };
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
        language={language}
        onOpen={handleOpen}
        moreAvailable={status !== 'Exhausted'}
        onLoadMore={status === 'CanLoadMore' ? () => loadMore(12) : undefined}
      />
      {status !== 'Exhausted' && (
        <p className="text-xs text-muted-foreground">
          Search covers the datasets loaded so far. Load more to explore further releases.
        </p>
      )}
      <LoadMore status={status} onClick={() => loadMore(12)} label="Load more datasets" />
      <DatasetDialog
        dataset={dataset}
        returnFocusTo={triggerRef}
        onClose={() => onSelect(undefined)}
      >
        {dataset && (
          <DatasetBoundary key={dataset.id}>
            <ConnectedRecords
              releaseId={dataset.id as Id<'changaDatasetReleases'>}
              dataset={dataset}
            />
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

function AccountDatasets({
  search,
  language,
  selected,
  onSelect,
}: {
  search: string;
  language?: string;
  selected?: string;
  onSelect: (id: string | undefined) => void;
}) {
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
      <ConnectedDatasets
        search={search}
        language={language}
        selected={selected}
        onSelect={onSelect}
      />
    </DatasetBoundary>
  );
}

export default function MaktabaDatasets({
  search,
  language,
  selectedDataset,
  onSelectDataset,
}: {
  search: string;
  language?: string;
  selectedDataset?: string;
  onSelectDataset?: (id: string | undefined) => void;
}) {
  const [internalSelected, setInternalSelected] = useState<string>();
  const selected = onSelectDataset ? selectedDataset : internalSelected;
  const onSelect = onSelectDataset ?? setInternalSelected;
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
        <DemoDatasets
          search={search}
          language={language}
          selected={selected}
          onSelect={onSelect}
        />
      ) : process.env.NEXT_PUBLIC_CONVEX_URL ? (
        <AccountDatasets
          search={search}
          language={language}
          selected={selected}
          onSelect={onSelect}
        />
      ) : (
        <Notice>
          Community datasets need a connection to Samiati. Explore the cultural collections below
          while they’re unavailable.
        </Notice>
      )}
    </section>
  );
}
