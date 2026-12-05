'use client';

import React from 'react';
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
    <div className={cn('min-w-0', className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onValueChange(event.target.value as T)}
        className="w-full"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default SettingsSelect;
