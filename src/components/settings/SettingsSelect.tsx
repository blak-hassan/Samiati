'use client';

import React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SettingsSelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export interface SettingsSelectProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: SettingsSelectOption<T>[];
  /** Accessible label for the control. */
  label: string;
  className?: string;
}

/**
 * A styled native select.
 *
 * The project does not ship `@radix-ui/react-select`, so this uses the native
 * control — it keeps full keyboard and screen-reader support and works on
 * mobile, where T3Chat's custom listbox would need extra work.
 */
function SettingsSelect<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: SettingsSelectProps<T>) {
  return (
    <div className={cn('relative', className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onValueChange(event.target.value as T)}
        className="min-h-11 w-full min-w-[9rem] cursor-pointer appearance-none rounded-xl border border-input bg-background pr-8 pl-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
    </div>
  );
}

export default SettingsSelect;
