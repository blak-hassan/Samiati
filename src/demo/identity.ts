'use client';

import { useSyncExternalStore } from 'react';

export const DEMO_IDENTITY_KEY = 'samiati:demo:identity:v1';
type Identity = { signedIn: boolean; email: string };
const DEFAULT_IDENTITY: Identity = { signedIn: true, email: 'amina@example.test' };
let snapshot: Identity | null = null;
const listeners = new Set<() => void>();
function read(): Identity {
  if (typeof window === 'undefined') return DEFAULT_IDENTITY;
  if (snapshot) return snapshot;
  try {
    const stored = JSON.parse(localStorage.getItem(DEMO_IDENTITY_KEY) ?? 'null');
    snapshot =
      stored && typeof stored.signedIn === 'boolean' && typeof stored.email === 'string'
        ? { signedIn: stored.signedIn, email: stored.email.slice(0, 254) }
        : { ...DEFAULT_IDENTITY };
  } catch {
    snapshot = { ...DEFAULT_IDENTITY };
  }
  return snapshot!;
}
function update(next: Identity) {
  snapshot = next;
  try {
    localStorage.setItem(DEMO_IDENTITY_KEY, JSON.stringify(next));
  } catch {
    /* in-memory demo still works */
  }
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const changed = (event: StorageEvent) => {
    if (event.key !== DEMO_IDENTITY_KEY && event.key !== null) return;
    snapshot = null;
    listeners.forEach((notify) => notify());
  };
  window.addEventListener('storage', changed);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', changed);
  };
}
export const useDemoIdentity = () => useSyncExternalStore(subscribe, read, () => DEFAULT_IDENTITY);
export function signInDemo(email = DEFAULT_IDENTITY.email) {
  update({ signedIn: true, email: email.trim().slice(0, 254) || DEFAULT_IDENTITY.email });
}
export function signOutDemo(callback?: () => void) {
  update({ ...read(), signedIn: false });
  callback?.();
}
