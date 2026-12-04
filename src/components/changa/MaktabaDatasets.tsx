'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { useConvexAuth, usePaginatedQuery, useQuery } from 'convex/react';
import { ArrowRight, Check, Copy, Download, Search } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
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
import { maktabaLanguageName, maktabaSearchText } from '@/lib/maktabaLanguages';
import { maktabaHref } from '@/lib/maktabaLocation';
import { demoChallengeRecords, useDemoEcosystem } from '@/demo/ecosystem/store';
import { ChangaQueryBoundary } from './ChangaPilotView';
import { MaktabaCard, MaktabaNotice } from './MaktabaCard';

const PAGE_SIZE = 12;
const MAX_AUTOMATIC_PAGES = 3;
const releaseDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

type Dataset = {
  id: string;
  name: string;
  version: string;
  challengeTitle: string;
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

type DatasetFilters = { search: string; language: string };
type DatasetViewProps = DatasetFilters & {
  selected?: string;
  onSelect: (id: string | undefined) => void;
};
type DatasetResults = ReturnType<
  typeof usePaginatedQuery<typeof api.changa.library.listDatasetReleases>
>;

function buildCitation(record: LibraryRecord, dataset?: Dataset) {
  const parts = [
    record.source ? `Source: ${record.source}` : null,
    record.text ? `Contribution: ${record.text}` : null,
    record.transcript ? `Transcript: ${record.transcript}` : null,
    record.context ? `Context: ${record.context}` : null,
    dataset ? `Dataset: ${dataset.name} (${dataset.version})` : null,
    dataset ? `Challenge: ${dataset.challengeTitle}` : null,
    `Record: ${record.id}`,
    dataset
      ? new URL(
          maktabaHref({ category: 'datasets', search: '', language: 'all', dataset: dataset.id }),
          window.location.origin
        ).href
      : null,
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
      challenge: dataset?.challengeTitle,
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
  const [copyFailed, setCopyFailed] = useState(false);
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

  const licenses = [
    ...new Set(visibleRecords.flatMap(({ license }) => (license ? [license] : []))),
  ];

  async function copyRecordCitation(record: LibraryRecord) {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(buildCitation(record, dataset));
      setCopiedId(record.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === record.id ? null : current));
      }, 2000);
    } catch {
      setCopiedId(null);
      setCopyFailed(true);
    }
  }

  return (
    <div className="space-y-4">
      {records.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Download includes {visibleRecords.length} loaded matching{' '}
          {visibleRecords.length === 1 ? 'record' : 'records'}.
          {dataset && ` Version ${dataset.version}.`}
          {licenses.length > 0 && ` Licenses for these records ${licenses.join(', ')}.`}
          {isDemoMode && ' Demo samples.'}
        </p>
      )}
      {copyFailed && (
        <p role="status" className="text-sm">
          Citation could not be copied. You can select and copy the record details.
        </p>
      )}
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
        <MaktabaNotice>No loaded records match your filter.</MaktabaNotice>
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
  onOpen,
}: {
  datasets: Dataset[];
  onOpen: (id: string, trigger: HTMLButtonElement) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {datasets.map((item) => (
        <MaktabaCard
          key={item.id}
          title={item.name}
          type={isDemoMode ? 'Demo dataset' : 'Published dataset'}
          source={item.challengeTitle === item.name ? 'Completed challenge' : item.challengeTitle}
          languages={item.languages}
          detail={[
            `Version ${item.version}`,
            item.count !== undefined
              ? `${item.count} sample ${item.count === 1 ? 'record' : 'records'}`
              : null,
            item.createdAt !== undefined ? `Created ${releaseDate.format(item.createdAt)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          action={
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={(event) => onOpen(item.id, event.currentTarget)}
              aria-label={`View records in ${item.name}`}
            >
              View records <ArrowRight aria-hidden="true" />
            </Button>
          }
        />
      ))}
    </div>
  );
}

function DatasetDialog({
  open,
  onClose,
  returnFocusTo,
  children,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl"
        onCloseAutoFocus={(event) => {
          const trigger = returnFocusTo.current;
          const target =
            trigger && document.contains(trigger)
              ? trigger
              : document.getElementById('maktaba-search');
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

function DatasetHeading({ dataset }: { dataset?: Dataset }) {
  return (
    <DialogHeader className="pr-8 text-left">
      <DialogTitle className="font-display text-xl">
        {dataset?.name ?? 'Dataset records'}
      </DialogTitle>
      <DialogDescription>
        {dataset && `Version ${dataset.version} · `}
        {dataset && dataset.challengeTitle !== dataset.name && `${dataset.challengeTitle} · `}
        {isDemoMode
          ? 'Sample records published from a completed demo challenge.'
          : 'Records published from a completed challenge with contributor permission.'}
      </DialogDescription>
    </DialogHeader>
  );
}

function DemoDatasets({ search, language, selected, onSelect }: DatasetViewProps) {
  const { challenges, contributions } = useDemoEcosystem();
  const datasets = challenges.flatMap((challenge) => {
    if (challenge.status !== 'completed' || !challenge.publishedToMaktaba) return [];
    const records = demoChallengeRecords(challenge, contributions);
    if (records.length === 0) return [];
    return [
      {
        id: challenge.id,
        name: challenge.title,
        challengeTitle: challenge.title,
        version: 'demo',
        languages: [...new Set(records.map(({ language }) => language))],
        count: records.length,
        records,
      },
    ];
  });
  const query = maktabaSearchText(search);
  const matches = datasets.filter(
    (item) =>
      (language === 'all' || item.languages.includes(language)) &&
      (!query ||
        maktabaSearchText([item.name, item.version, ...item.languages].join(' ')).includes(query))
  );
  const dataset = datasets.find((item) => item.id === selected);
  const records =
    dataset?.records.map((item) => ({
      id: item.id,
      language: item.language,
      type: item.type,
      source: item.title,
      text: item.text,
    })) ?? [];
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      {matches.length ? (
        <DatasetCards
          datasets={matches}
          onOpen={(id, trigger) => {
            triggerRef.current = trigger;
            onSelect(id);
          }}
        />
      ) : (
        <MaktabaNotice>
          {search || language !== 'all'
            ? 'No demo datasets match these filters.'
            : 'No completed demo challenges have a published dataset yet.'}
        </MaktabaNotice>
      )}
      <DatasetDialog
        open={Boolean(selected)}
        onClose={() => onSelect(undefined)}
        returnFocusTo={triggerRef}
      >
        <DatasetHeading dataset={dataset} />
        {dataset ? (
          <RecordList key={dataset.id} records={records} dataset={dataset} />
        ) : (
          <MaktabaNotice>This demo dataset is unavailable in this browser.</MaktabaNotice>
        )}
      </DatasetDialog>
    </>
  );
}

function useScanSparsePages(
  status: DatasetResults['status'],
  empty: boolean,
  loadMore: DatasetResults['loadMore']
) {
  const pagesRequested = useRef(0);
  useEffect(() => {
    if (empty && status === 'CanLoadMore' && pagesRequested.current < MAX_AUTOMATIC_PAGES) {
      pagesRequested.current++;
      loadMore(PAGE_SIZE);
    }
  }, [empty, loadMore, status]);
}

function LoadMore({
  status,
  onClick,
  label,
}: {
  status: DatasetResults['status'];
  onClick: () => void;
  label: string;
}) {
  if (status === 'Exhausted' || status === 'LoadingFirstPage') return null;
  return (
    <Button
      type="button"
      variant="outline"
      className="min-h-11 self-start"
      disabled={status !== 'CanLoadMore'}
      onClick={onClick}
    >
      {status === 'LoadingMore' ? 'Checking more…' : label}
    </Button>
  );
}

function ConnectedRecords({ releaseId }: { releaseId: string }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.changa.library.listDatasetExamples,
    { releaseId, includeReleaseSummary: true },
    { initialNumItems: PAGE_SIZE }
  );
  useScanSparsePages(status, results.length === 0, loadMore);
  const release = results[0]?.release;
  const dataset = release
    ? {
        id: release._id,
        name: release.name,
        version: release.version,
        challengeTitle: release.challengeTitle,
        languages: [...new Set(results.map((item) => maktabaLanguageName(item.languageCode)))],
      }
    : undefined;
  const records = results.map((item) => ({
    id: item._id,
    language: maktabaLanguageName(item.languageCode),
    type: item.exampleType,
    source: item.sourceText,
    text: item.targetText,
    transcript: item.transcriptText,
    context: item.contextText,
    license: item.license,
  }));
  return (
    <>
      <DatasetHeading dataset={dataset} />
      {dataset ? (
        <RecordList records={records} dataset={dataset} />
      ) : (
        <MaktabaNotice>
          <p role="status">
            {status === 'LoadingFirstPage' || status === 'LoadingMore'
              ? 'Checking for published records…'
              : status === 'Exhausted'
                ? 'This dataset is unavailable or has no current public records.'
                : 'There are more records to check for this dataset.'}
          </p>
        </MaktabaNotice>
      )}
      <LoadMore
        status={status}
        onClick={() => loadMore(PAGE_SIZE)}
        label={dataset ? 'Load more records' : 'Check more records'}
      />
    </>
  );
}

function ConnectedDatasetResults({
  search,
  language,
  onOpen,
}: DatasetFilters & {
  onOpen: (id: string, trigger: HTMLButtonElement) => void;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.changa.library.listDatasetReleases,
    {
      ...(search ? { search } : {}),
      ...(language !== 'all' ? { language } : {}),
    },
    { initialNumItems: PAGE_SIZE }
  );
  const merged = new Map<string, Dataset>();
  for (const item of results) {
    const previous = merged.get(item._id);
    merged.set(item._id, {
      id: item._id,
      name: item.name,
      version: item.version,
      challengeTitle: item.challengeTitle,
      createdAt: item.createdAt,
      languages: [
        ...new Set([
          ...(previous?.languages ?? []),
          ...item.languageScope.map(maktabaLanguageName),
        ]),
      ],
    });
  }
  const datasets = [...merged.values()];
  const hasFilters = Boolean(search || language !== 'all');
  useScanSparsePages(status, datasets.length === 0, loadMore);
  if (status === 'LoadingFirstPage')
    return (
      <p role="status" className="text-sm">
        Checking community releases…
      </p>
    );
  return (
    <>
      {datasets.length > 0 ? (
        <DatasetCards datasets={datasets} onOpen={onOpen} />
      ) : (
        <MaktabaNotice>
          <p role="status">
            {status === 'Exhausted'
              ? hasFilters
                ? 'No published datasets match these filters.'
                : 'No completed challenges have a published dataset yet.'
              : hasFilters
                ? 'No matches on the pages checked so far.'
                : 'No published datasets on the pages checked so far.'}
          </p>
        </MaktabaNotice>
      )}
      {status !== 'Exhausted' && datasets.length > 0 && (
        <p className="text-sm text-muted-foreground">More releases are available to check.</p>
      )}
      <LoadMore
        status={status}
        onClick={() => loadMore(PAGE_SIZE)}
        label={hasFilters ? 'Continue search' : 'Load more datasets'}
      />
    </>
  );
}

function DatasetBoundary({ children, dialog = false }: { children: ReactNode; dialog?: boolean }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <ChangaQueryBoundary
      key={attempt}
      fallback={() => (
        <>
          {dialog && <DatasetHeading />}
          <MaktabaNotice>
            <p role="alert">
              {dialog
                ? 'The dataset records could not be loaded.'
                : 'Community datasets could not be loaded.'}
            </p>
            <Button
              variant="outline"
              onClick={() => setAttempt(attempt + 1)}
              className="min-h-11 self-start"
            >
              Try again
            </Button>
          </MaktabaNotice>
        </>
      )}
    >
      {children}
    </ChangaQueryBoundary>
  );
}

function ConnectedDatasets({ search, language, selected, onSelect }: DatasetViewProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <DatasetBoundary key={JSON.stringify([search, language])}>
        <ConnectedDatasetResults
          search={search}
          language={language}
          onOpen={(id, trigger) => {
            triggerRef.current = trigger;
            onSelect(id);
          }}
        />
      </DatasetBoundary>
      <DatasetDialog
        open={Boolean(selected)}
        onClose={() => onSelect(undefined)}
        returnFocusTo={triggerRef}
      >
        {selected && (
          <DatasetBoundary dialog key={selected}>
            <ConnectedRecords releaseId={selected} />
          </DatasetBoundary>
        )}
      </DatasetDialog>
    </>
  );
}

function AccountDatasets({ returnHref, ...props }: DatasetViewProps & { returnHref: string }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const availability = useQuery(api.changa.library.getLibraryAvailability, isLoading ? 'skip' : {});
  if (isLoading || !availability)
    return (
      <p role="status" className="text-sm">
        Connecting to community datasets…
      </p>
    );
  if (!availability.datasetReleaseEnabled)
    return (
      <MaktabaNotice>
        Community dataset releases are not enabled in this environment yet. Cultural resources are
        available.
      </MaktabaNotice>
    );
  if (!isAuthenticated)
    return (
      <MaktabaNotice>
        <p>
          Sign in to browse community datasets. Cultural resources are available without an account.
        </p>
        <Button asChild variant="outline" className="min-h-11 self-start">
          <Link href={`/sign-in?redirect_url=${encodeURIComponent(returnHref)}`}>Sign in</Link>
        </Button>
      </MaktabaNotice>
    );
  if (availability.accountReady === false)
    return (
      <MaktabaNotice>
        <p>Finish setting up your Samiati account to browse community datasets.</p>
        <Button asChild variant="outline" className="min-h-11 self-start">
          <Link href="/dashboard/profile">Open profile</Link>
        </Button>
      </MaktabaNotice>
    );
  return <ConnectedDatasets {...props} />;
}

export default function MaktabaDatasets({
  search,
  language,
  selectedDataset,
  onSelectDataset,
  returnHref,
}: {
  search: string;
  language: string;
  selectedDataset?: string;
  onSelectDataset: (id: string | undefined) => void;
  returnHref: string;
}) {
  const props = { search, language, selected: selectedDataset, onSelect: onSelectDataset };
  return (
    <section aria-labelledby="maktaba-datasets-heading" className="space-y-3">
      <h2 id="maktaba-datasets-heading" className="font-display text-xl font-semibold">
        Community datasets
      </h2>
      <p className="text-sm text-muted-foreground">
        {isDemoMode
          ? 'Explore sample datasets published from completed demo challenges.'
          : 'Browse datasets published from completed challenges.'}
      </p>
      {isDemoMode ? (
        <DemoDatasets {...props} />
      ) : process.env.NEXT_PUBLIC_CONVEX_URL ? (
        <DatasetBoundary>
          <AccountDatasets {...props} returnHref={returnHref} />
        </DatasetBoundary>
      ) : (
        <MaktabaNotice>
          Community datasets need a connection to Samiati. You can still browse cultural resources.
        </MaktabaNotice>
      )}
    </section>
  );
}
