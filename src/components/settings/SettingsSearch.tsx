'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Search, Settings2, X } from 'lucide-react';
import {
  searchSettingsCatalog,
  VISIBLE_SETTINGS_CATALOG,
  SETTINGS_SECTIONS,
  VISIBLE_SETTINGS_SECTIONS,
  SettingsSearchEntry,
} from '@/lib/settings';
import { cn } from '@/lib/utils';

export interface SettingsSearchProps {
  className?: string;
  /** Compact variant for embedding inside the settings rail. */
  compact?: boolean;
  /** Called after a result is chosen — defaults to client-side navigation. */
  onNavigate?: (entry: SettingsSearchEntry) => void;
}

/**
 * Search across every individual setting.
 *
 * T3Chat keeps a catalogue of all of its settings (`settingsSearch.ts`) and
 * searches it from a single field, so "dark mode" or "2FA" jumps straight to
 * the row rather than making the user browse sections.
 */
const SettingsSearch: React.FC<SettingsSearchProps> = ({
  className,
  compact = false,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return searchSettingsCatalog(query)
      .filter((entry) => !entry.hidden)
      .slice(0, 8);
  }, [query]);

  const sectionTitle = (sectionId: string) =>
    SETTINGS_SECTIONS.find((section) => section.id === sectionId)?.title ?? sectionId;

  const handleSelect = (entry: SettingsSearchEntry) => {
    setQuery('');
    inputRef.current?.blur();
    if (onNavigate) {
      onNavigate(entry);
      return;
    }
    const destination =
      entry.id.startsWith('section.') || entry.path.includes('#') || entry.path.includes('?')
        ? entry.path
        : `${entry.path}#${entry.id}`;
    const url = new URL(destination, window.location.origin);
    if (
      url.hash &&
      url.pathname === window.location.pathname &&
      url.search === window.location.search
    ) {
      // App Router updates the pathname on cross-page navigation, but a
      // same-page result also needs to focus the setting (even on repeat).
      const oldURL = window.location.href;
      if (url.href !== oldURL) window.history.pushState(null, '', url.href);
      window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: url.href }));
      return;
    }
    router.push(destination);
  };

  const totalCount = VISIBLE_SETTINGS_CATALOG.length;

  return (
    <div className={cn('relative', className)}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setQuery('');
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && results.length > 0) {
              event.preventDefault();
              handleSelect(results[0]);
            }
          }}
          placeholder="Search settings…"
          aria-label="Search settings"
          className={cn(
            'w-full rounded-xl border border-input bg-background pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden',
            compact ? 'min-h-10 text-xs' : 'min-h-11 px-10 text-sm'
          )}
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 size-6 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {!query && !compact ? (
        <p className="mt-2 px-1 text-xs text-muted-foreground flex items-center gap-1.5">
          <Settings2 className="w-3.5 h-3.5" />
          {totalCount} settings across {VISIBLE_SETTINGS_SECTIONS.length} sections
        </p>
      ) : null}

      {query ? (
        <div
          className={cn(
            'mt-2 overflow-hidden rounded-2xl border border-border/70 bg-card',
            compact && 'shadow-lg'
          )}
        >
          {results.length > 0 ? (
            <ul className="max-h-80 overflow-y-auto divide-y divide-border/30">
              {results.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(entry)}
                    className="w-full text-left px-4 py-3 hover:bg-muted/40 transition-colors group flex items-start gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-foreground truncate">{entry.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{entry.description}</p>
                    </div>
                    <span className="shrink-0 text-xs font-bold uppercase tracking-wider text-muted-foreground bg-muted/60 px-2 py-1 rounded-full">
                      {sectionTitle(entry.section)}
                    </span>
                    <CornerDownLeft className="w-3.5 h-3.5 shrink-0 mt-1 text-muted-foreground/0 group-hover:text-muted-foreground transition-colors" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              No settings match “{query}”.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default SettingsSearch;
