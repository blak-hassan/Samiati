'use client';

import { useCallback } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

const IDLE_MS = 30 * 60 * 1000;
const DAY_MS = 86_400_000;
type Session = { id: string; touchedAt: number };
type Event = 'workspace_opened' | 'task_started' | 'task_skipped';
let memorySession: (Session & { accountId: string }) | undefined;

export function getChangaTelemetrySession(accountId: string): string | undefined {
  if (typeof window === 'undefined' || !window.crypto?.randomUUID) return;
  const key = `changa-pilot-session:${accountId}`;
  const now = Date.now();
  let previous: Session | undefined =
    memorySession?.accountId === accountId ? memorySession : undefined;
  try {
    const saved = window.sessionStorage.getItem(key);
    if (saved) previous = JSON.parse(saved) as Session;
  } catch {
    // The current page can still use an in-memory session.
  }
  const id =
    previous &&
    typeof previous.id === 'string' &&
    now >= previous.touchedAt &&
    now - previous.touchedAt < IDLE_MS &&
    Math.floor(previous.touchedAt / DAY_MS) === Math.floor(now / DAY_MS)
      ? previous.id
      : window.crypto.randomUUID();
  const session = { id, touchedAt: now };
  memorySession = { ...session, accountId };
  try {
    window.sessionStorage.setItem(key, JSON.stringify(session));
  } catch {
    // Reporting must never block a contribution.
  }
  return id;
}

export function useChangaPilotTelemetry(accountId: string) {
  const recordInteraction = useMutation(api.changa.pilotTelemetry.recordInteraction);
  return useCallback(
    (event: Event, taskId?: Id<'changaTasks'>) => {
      const sessionId = getChangaTelemetrySession(accountId);
      if (sessionId) {
        void recordInteraction({ expectedClerkId: accountId, sessionId, event, taskId }).catch(
          () => undefined
        );
      }
    },
    [accountId, recordInteraction]
  );
}
