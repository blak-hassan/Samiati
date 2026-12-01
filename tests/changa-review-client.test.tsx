// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const client = vi.hoisted(() => ({
  actor: 'clerk-user',
  role: null as string | null,
  calls: [] as Array<[string, unknown]>,
  demo: false,
}));
vi.mock('../convex/_generated/api', () => ({
  api: {
    changa: {
      tasks: { getPilotAccess: 'access' },
      reputation: { getMyChangaRole: 'role' },
      validation: {
        listValidationQueuePage: 'queue',
        getValidationBundle: 'bundle',
        submitValidationVote: 'vote',
        escalateSubmission: 'escalate',
        resolveModeration: 'resolve',
      },
    },
  },
}));
vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { id: client.actor }, isLoaded: true }),
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
  useQuery: (ref: string, args?: unknown) => {
    client.calls.push([ref, args]);
    if (args === 'skip') return undefined;
    if (ref === 'access')
      return {
        status: 'ready',
        languages: ['sw', 'yo'],
        canWrite: true,
        taskTypes: ['phrase_translation'],
      };
    if (ref === 'role') return client.role;
    if (ref === 'queue') return { page: [], isDone: true, continueCursor: '' };
    if (ref === 'bundle') return undefined;
    return undefined;
  },
  useMutation: () => vi.fn().mockResolvedValue({}),
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return client.demo;
  },
}));
vi.mock('../src/lib/changa', () => ({ changaTaskShortLabel: (value: string) => value }));
vi.mock('../src/components/ui/button', () => ({
  Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props}>{children}</button>
  ),
}));
vi.mock('../src/components/ui/card', () => ({
  Card: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div {...props}>{children}</div>
  ),
}));
vi.mock('../src/components/ui/label', () => ({
  Label: (props: React.LabelHTMLAttributes<HTMLLabelElement>) => <label {...props} />,
}));
vi.mock('../src/components/ui/textarea', () => ({
  Textarea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} />,
}));
vi.mock('lucide-react', () => {
  const Icon = () => <svg />;
  return { CheckCircle2: Icon, Flag: Icon, Languages: Icon, Loader2: Icon, ShieldAlert: Icon };
});
import ValidationRunner from '../src/components/changa/ValidationRunner';

let host: HTMLDivElement;
let root: Root;
function render(mode: 'review' | 'moderation' = 'review', languageCode?: string) {
  act(() =>
    root.render(
      <ValidationRunner mode={mode} languageCode={languageCode} goBack={() => undefined} />
    )
  );
}
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://convex.invalid');
  client.actor = 'clerk-user';
  client.role = null;
  client.calls = [];
  client.demo = false;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
});

describe('Changa review client authority and session boundaries', () => {
  it('requires an explicit server-returned language before reading a role or queue', () => {
    render();
    expect(host.textContent).toContain('Choose a permitted language');
    expect(client.calls.filter(([ref, args]) => ref === 'role' && args !== 'skip')).toHaveLength(0);
    expect(client.calls.filter(([ref, args]) => ref === 'queue' && args !== 'skip')).toHaveLength(
      0
    );
    const language = host.querySelector('select')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(
        language,
        'yo'
      );
      language.dispatchEvent(new Event('change', { bubbles: true }));
    });
    client.role = 'community_reviewer';
    render();
    expect(
      client.calls.some(
        ([ref, args]) =>
          ref === 'role' &&
          JSON.stringify(args) ===
            JSON.stringify({ expectedClerkId: 'clerk-user', languageCode: 'yo' })
      )
    ).toBe(true);
    expect(
      client.calls.some(
        ([ref, args]) =>
          ref === 'queue' &&
          JSON.stringify(args) ===
            JSON.stringify({
              expectedClerkId: 'clerk-user',
              languageCode: 'yo',
              moderationOnly: false,
              paginationOpts: { cursor: null, numItems: 20 },
            })
      )
    ).toBe(true);
  });
  it('removes moderator context immediately when the selected-language role is revoked', () => {
    client.role = 'language_moderator';
    // Initial language selection through the route prop avoids a client supplied authority value.
    render('moderation', 'sw');
    client.role = null;
    render('moderation', 'sw');
    expect(host.textContent).toContain('language moderators only');
    expect(host.textContent).not.toContain('Moderator review context');
    expect(client.calls.some(([ref, args]) => ref === 'queue' && args === 'skip')).toBe(true);
  });
});
