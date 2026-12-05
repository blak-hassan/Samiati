'use client';

import React, { useId, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PRODUCT_LANGUAGES } from '@/lib/productLanguages';
import { cn } from '@/lib/utils';

export interface Language {
  code: string;
  nllbCode: string;
  name: string;
}

// Configured routes are not guarantees of service availability or quality.
export const LANGUAGES: Language[] = PRODUCT_LANGUAGES.filter(
  (language) => language.text === 'configured'
).map(({ code, nllbCode, name }) => ({ code, nllbCode: nllbCode ?? code, name }));

interface LanguageSelectorProps {
  selectedLanguage?: Language;
  onSelect: (language: Language) => void;
  availableLanguages?: Language[];
  capabilitiesAvailable?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
}

export function LanguageSelector({
  selectedLanguage,
  onSelect,
  availableLanguages,
  capabilitiesAvailable,
  open,
  onOpenChange,
  disabled,
}: LanguageSelectorProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const searchId = useId();
  const hasCapabilities = capabilitiesAvailable ?? true;
  const selectableLanguages = availableLanguages ?? LANGUAGES;
  const effectiveLanguage =
    selectedLanguage ?? (availableLanguages === undefined ? selectableLanguages[0] : undefined);
  const updateOpen = onOpenChange ?? setInternalOpen;
  const filtered = selectableLanguages.filter((language) =>
    `${language.name} ${language.code}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <Popover open={open ?? internalOpen} onOpenChange={updateOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          disabled={disabled || !hasCapabilities || selectableLanguages.length === 0}
          className="samiati-select-trigger max-w-full gap-1.5 px-2 text-xs text-muted-foreground"
          aria-label={
            hasCapabilities && selectableLanguages.length
              ? effectiveLanguage
                ? `Conversation language: ${effectiveLanguage.name}. Choose a language`
                : 'Choose a text language'
              : 'Text language unavailable'
          }
        >
          <Globe className="size-4" aria-hidden="true" />
          <span className="truncate">
            {hasCapabilities && selectableLanguages.length
              ? (effectiveLanguage?.name ?? 'Choose language')
              : 'Unavailable'}
          </span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={16}
        className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-[min(21rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border-border/70 bg-popover p-0 shadow-md"
      >
        <div className="shrink-0 border-b border-border/70 p-4">
          <p className="mb-1 font-display font-semibold">Make yourself understood.</p>
          <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
            {!hasCapabilities || selectableLanguages.length === 0
              ? 'No text languages are currently available for this account.'
              : 'Text chat is experimental. Availability and answer quality can vary. Browser dictation, when offered, is separate from Samiati text chat.'}
          </p>
          <label htmlFor={searchId} className="sr-only">
            Search conversation languages
          </label>
          <div className="relative">
            <Search
              className="absolute left-3 top-3.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={searchId}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find your language"
              className="h-11 pl-9"
              autoComplete="off"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Text languages">
          {!hasCapabilities || selectableLanguages.length === 0 ? (
            <p role="status" className="px-3 py-6 text-sm text-muted-foreground">
              Text chat is unavailable right now. Check back later.
            </p>
          ) : (
            filtered.map((language) => (
              <button
                key={language.code}
                type="button"
                aria-pressed={effectiveLanguage?.code === language.code}
                onClick={() => {
                  onSelect(language);
                  updateOpen(false);
                  setSearch('');
                }}
                className={cn(
                  'samiati-dropdown-option flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-secondary',
                  effectiveLanguage?.code === language.code && 'bg-secondary'
                )}
              >
                <span>
                  <span className="block text-sm font-semibold">{language.name}</span>
                  <span className="text-xs text-muted-foreground">Text chat · experimental</span>
                </span>
                {effectiveLanguage?.code === language.code && (
                  <Check className="size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                )}
              </button>
            ))
          )}
          {hasCapabilities && selectableLanguages.length > 0 && !filtered.length && (
            <p role="status" className="px-3 py-6 text-sm text-muted-foreground">
              No matching text language. Explore planned languages below.
            </p>
          )}
        </div>
        <Link
          href="/languages"
          className="flex min-h-11 shrink-0 items-center border-t border-border/70 px-4 text-sm font-medium text-primary-ink hover:underline"
        >
          Explore all languages and availability →
        </Link>
      </PopoverContent>
    </Popover>
  );
}
