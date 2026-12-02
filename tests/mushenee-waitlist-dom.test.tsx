// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import FeedPage from '../src/app/dashboard/feed/page';

const session = vi.hoisted(() => ({
  userId: null as string | null,
  join: vi.fn<
    (identity: { expectedClerkId: string } | { visitorId: string }) => Promise<{ count: number }>
  >(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ userId: session.userId, isLoaded: true }),
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isLoading: false, isAuthenticated: Boolean(session.userId) }),
  useQuery: () => ({ joined: false }),
  useMutation: () => session.join,
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
});

it.each([null, 'account-a'])(
  'offers registration and shows the confirmed total for %s',
  async (userId) => {
    vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.invalid');
    session.userId = userId;
    session.join
      .mockReset()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ count: 12 });
    const container = document.createElement('div');
    const root = createRoot(container);
    try {
      act(() => root.render(<FeedPage />));
      expect(container.querySelector('h1')?.textContent).toBe(
        'Wakenya mnapiganga kelele sana kwa mtandao, mnadai kyenu?'
      );
      const button = Array.from(container.querySelectorAll('button')).find(
        (element) => element.textContent === 'Join waitlist'
      );
      expect(button).toBeDefined();
      expect(container.textContent).not.toContain('registrations on the Mushenee waitlist');
      await act(async () => button?.click());
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('Please try again');
      expect(container.textContent).not.toContain('registrations on the Mushenee waitlist');
      await act(async () => button?.click());
      expect(session.join).toHaveBeenLastCalledWith(
        userId
          ? { expectedClerkId: userId }
          : { visitorId: localStorage.getItem('mushenee_visitor_id') }
      );
      expect(container.querySelector('[role="status"]')?.textContent).toContain(
        '12 registrations on the Mushenee waitlist'
      );
    } finally {
      act(() => root.unmount());
    }
  }
);
