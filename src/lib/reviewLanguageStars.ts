'use client';

import { useSyncExternalStore } from 'react';

const STARRED_LANGUAGES_KEY = 'samiati:review:starred-languages:v1';
const EMPTY: string[] = [];

function parseList(raw: string | null): string[] {
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : EMPTY;
  } catch {
    return EMPTY;
  }
}

let cachedRaw: string | null = null;
let cachedList: string[] = EMPTY;
const listeners = new Set<() => void>();

function snapshot(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STARRED_LANGUAGES_KEY);
  } catch {
    // Storage unavailable (privacy mode): keep the in-memory list for this visit.
    return cachedList;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedList = parseList(raw);
  }
  return cachedList;
}

function serverSnapshot(): string[] {
  return EMPTY;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== STARRED_LANGUAGES_KEY) return;
    cachedRaw = null;
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Languages the reviewer starred so they stay pinned at the top of the
 * review language menu, across visits and browser restarts.
 */
export function useStarredLanguages(): string[] {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

export function toggleStarredLanguage(language: string): string[] {
  const current = snapshot();
  const next = language
    ? current.includes(language)
      ? current.filter((item) => item !== language)
      : [...current, language]
    : current;
  try {
    window.localStorage.setItem(STARRED_LANGUAGES_KEY, JSON.stringify(next));
    cachedRaw = JSON.stringify(next);
  } catch {
    /* Storage may be disabled; the star then lasts for this visit only. */
  }
  cachedList = next;
  listeners.forEach((listener) => listener());
  return next;
}
