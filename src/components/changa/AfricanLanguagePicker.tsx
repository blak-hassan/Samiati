'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Globe2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  AFRICAN_LANGUAGE_CATALOG,
  searchAfricanLanguages,
  type AfricanLanguage,
} from '@/lib/changaLanguageCatalog';

const PAGE_SIZE = 36;
export default function AfricanLanguagePicker({
  value,
  onChange,
  getDetail,
  disabled,
  inline = false,
}: {
  value: AfricanLanguage | null;
  onChange: (language: AfricanLanguage) => void;
  getDetail?: (language: AfricanLanguage) => string | undefined;
  disabled?: boolean;
  inline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [active, setActive] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const scrollBox = useRef<HTMLDivElement>(null);
  const optionsId = useId();
  const matches = useMemo(
    () => searchAfricanLanguages(query, AFRICAN_LANGUAGE_CATALOG.length),
    [query]
  );
  const visible = matches.slice(0, visibleCount);

  useEffect(() => {
    if (open && active >= 0)
      document.getElementById(optionsId + '-' + active)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open, optionsId]);

  useEffect(() => {
    if (inline && open) searchBox.current?.focus();
  }, [inline, open]);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) updateQuery('');
  }

  function closeInline() {
    setOpen(false);
    if (inline) triggerRef.current?.focus();
  }

  function updateQuery(value: string) {
    setQuery(value);
    setVisibleCount(PAGE_SIZE);
    setActive(-1);
    if (scrollBox.current) scrollBox.current.scrollTop = 0;
  }

  function choose(language: AfricanLanguage) {
    onChange(language);
    closeInline();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (inline && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeInline();
    } else if (event.key === 'Enter') {
      event.preventDefault(); // A search must never submit the Add language form.
      const option = visible[active >= 0 ? active : 0];
      if (option) choose(option);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!visible.length) return;
      if (event.key === 'ArrowUp') {
        setActive((index) => (index <= 0 ? visible.length - 1 : index - 1));
      } else {
        if (active === visible.length - 1 && visible.length < matches.length) {
          setVisibleCount((count) => count + PAGE_SIZE);
          setActive(active + 1);
        } else {
          setActive((index) => (index >= visible.length - 1 ? 0 : index + 1));
        }
      }
    }
  }

  const trigger = (
    <Button
      ref={triggerRef}
      type="button"
      onClick={inline ? () => changeOpen(!open) : undefined}
      aria-expanded={inline ? open : undefined}
      aria-controls={inline && open ? optionsId + '-panel' : undefined}
      variant="outline"
      disabled={disabled}
      aria-label={value ? 'African language: ' + value.name : 'Choose an African language'}
      className="samiati-select-trigger h-auto min-h-11 w-full min-w-0 justify-between gap-2 rounded-xl px-3 text-left"
    >
      <span className="flex min-w-0 items-center gap-2">
        <Globe2 aria-hidden="true" className="size-4 shrink-0 text-primary-ink" />
        <span className="truncate">{value?.name ?? 'Choose an African language'}</span>
      </span>
      <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </Button>
  );
  const content = (
    <>
      {' '}
      <div className="flex min-w-0 shrink-0 items-center gap-1 border-b px-2 py-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Search languages"
          onClick={() => searchBox.current?.focus()}
          className="size-11 shrink-0"
        >
          <Search aria-hidden="true" className="size-4" />
        </Button>
        <input
          ref={searchBox}
          type="search"
          role="combobox"
          aria-label="Search African languages"
          aria-expanded={open}
          aria-controls={optionsId}
          aria-activedescendant={visible[active] ? optionsId + '-' + active : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Name, alias, or code"
          value={query}
          onChange={(event) => updateQuery(event.target.value)}
          onKeyDown={onKeyDown}
          className="min-h-11 min-w-0 flex-1 bg-transparent px-1 text-base text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear language search"
            onClick={() => {
              updateQuery('');
              searchBox.current?.focus();
            }}
            className="size-11 shrink-0"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        )}
      </div>
      <p role="status" className="sr-only">
        {matches.length} languages found.
      </p>
      <div ref={scrollBox} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          id={optionsId}
          role="listbox"
          aria-label="Matching African languages"
          className="space-y-0.5 p-1.5"
        >
          {visible.map((language, index) => {
            const detail = getDetail?.(language);
            const needle = query.trim().toLowerCase();
            const matchedAlias = needle
              ? language.aliases?.find((alias) => alias.toLowerCase().includes(needle))
              : undefined;
            return (
              <div
                key={language.id}
                id={optionsId + '-' + index}
                role="option"
                aria-selected={language.id === value?.id}
                data-highlighted={active === index ? '' : undefined}
                onMouseMove={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(language)}
                className="samiati-dropdown-option flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent data-[highlighted]:bg-accent"
              >
                <span className="min-w-0 flex-1 break-words">
                  <span className="block font-semibold">{language.name}</span>
                  {(language.id === 'keny1241' || matchedAlias) && (
                    <span className="block text-xs text-muted-foreground">
                      {language.id === 'keny1241'
                        ? 'Also: Kenyan Sign Language (KSL)'
                        : 'Also: ' + matchedAlias}
                    </span>
                  )}
                  {(detail || language.kind === 'sign' || language.iso || language.group) && (
                    <span className="block text-xs text-muted-foreground">
                      {[
                        detail,
                        language.kind === 'sign'
                          ? 'Sign language'
                          : language.group
                            ? 'Language group'
                            : '',
                        language.iso?.toUpperCase(),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                </span>
                {language.id === value?.id && (
                  <Check aria-hidden="true" className="size-4 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
        {!visible.length && (
          <p className="px-4 pb-4 text-sm text-muted-foreground">
            No matches. Try an alternate name or a shorter search.
          </p>
        )}
        {visible.length < matches.length && (
          <Button
            type="button"
            variant="ghost"
            className="m-1.5 min-h-11"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          >
            Show more languages
          </Button>
        )}
      </div>
      <p className="shrink-0 border-t px-3 py-2 text-xs text-muted-foreground">
        {matches.length.toLocaleString()} {matches.length === 1 ? 'language' : 'languages'} ·{' '}
        <a
          href="https://github.com/glottolog/glottolog-cldf/releases/tag/v5.4"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          Glottolog 5.4 · CC BY 4.0
        </a>
      </p>
    </>
  );
  if (inline)
    return (
      <div className="min-w-0 space-y-2">
        {trigger}
        {open && (
          <div
            id={optionsId + '-panel'}
            aria-label="African language picker"
            className="samiati-dropdown-panel flex max-h-[min(18rem,44dvh)] min-w-0 flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground"
          >
            {content}
          </div>
        )}
      </div>
    );
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        aria-label="African language picker"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchBox.current?.focus();
        }}
        className="samiati-dropdown-panel z-[60] flex max-h-[min(26rem,var(--radix-popover-content-available-height))] w-[var(--radix-popover-trigger-width)] min-w-0 flex-col gap-0 overflow-hidden rounded-xl p-0"
      >
        {content}
      </PopoverContent>
    </Popover>
  );
}
