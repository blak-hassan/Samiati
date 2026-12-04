'use client';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toggleStarredLanguage, useStarredLanguages } from '@/lib/reviewLanguageStars';

type LanguageOption = { value: string; label: string; count?: number };

export function ReviewLanguageMenu({
  id,
  languages,
  value,
  defaultOption,
  onChange,
  disabled,
}: {
  id: string;
  languages: readonly LanguageOption[];
  value: string;
  defaultOption: { value: string; label: string; disabled?: boolean };
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const starred = useStarredLanguages();
  const active = languages.find((language) => language.value === value);
  const pinned = languages.filter((language) => starred.includes(language.label));
  const unpinned = languages.filter((language) => !starred.includes(language.label));
  const isStarred = active !== undefined && starred.includes(active.label);

  const renderOption = (language: LanguageOption) => (
    <option key={language.value} value={language.value}>
      {language.label}
      {language.count !== undefined ? ` (${language.count})` : ''}
    </option>
  );

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-[1_1_14rem]">
        <Label htmlFor={id}>Language queue</Label>
        <select
          id={id}
          className="mt-2 min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value={defaultOption.value} disabled={defaultOption.disabled}>
            {defaultOption.label}
          </option>
          {pinned.length > 0 && <optgroup label="★ Starred">{pinned.map(renderOption)}</optgroup>}
          {unpinned.length > 0 && (
            <optgroup label="Languages">{unpinned.map(renderOption)}</optgroup>
          )}
        </select>
      </div>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        aria-pressed={isStarred}
        disabled={!active || disabled}
        onClick={() => {
          if (active) toggleStarredLanguage(active.label);
        }}
      >
        {isStarred ? '★ Starred' : '☆ Star this language'}
      </Button>
    </div>
  );
}
