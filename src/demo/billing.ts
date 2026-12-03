'use client';

import { useSyncExternalStore } from 'react';
export const DEMO_BILLING_KEY = 'samiati:demo:billing:v1';
export type DemoPlan = 'Free' | 'Pro' | 'Team';
type Billing = {
  plan: DemoPlan;
  invoices: { id: string; date: string; amount: string; status: string }[];
};
const INITIAL: Billing = {
  plan: 'Pro',
  invoices: [
    { id: 'DEMO-2026-1101', date: '2026-11-01', amount: 'Ksh 500', status: 'Simulated paid' },
    { id: 'DEMO-2026-1001', date: '2026-10-01', amount: 'Ksh 500', status: 'Simulated paid' },
  ],
};
let cache: Billing | null = null;
const listeners = new Set<() => void>();
function read() {
  if (typeof window === 'undefined') return INITIAL;
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(DEMO_BILLING_KEY) ?? 'null');
    cache =
      parsed && ['Free', 'Pro', 'Team'].includes(parsed.plan) && Array.isArray(parsed.invoices)
        ? parsed
        : structuredClone(INITIAL);
  } catch {
    cache = structuredClone(INITIAL);
  }
  return cache!;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const useDemoBilling = () => useSyncExternalStore(subscribe, read, () => INITIAL);
export function setDemoPlan(plan: DemoPlan) {
  const current = read();
  cache = {
    ...current,
    plan,
    invoices:
      plan === 'Free'
        ? current.invoices
        : [
            {
              id: `DEMO-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              amount: plan === 'Team' ? 'Ksh 2,000' : 'Ksh 500',
              status: 'Simulated paid',
            },
            ...current.invoices,
          ],
  };
  try {
    localStorage.setItem(DEMO_BILLING_KEY, JSON.stringify(cache));
  } catch {
    /* keep demo in memory */
  }
  listeners.forEach((listener) => listener());
}
