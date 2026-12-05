import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({ push: vi.fn(), prefetch: vi.fn(), back: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

import { useNavigation } from '../src/hooks/useNavigation';
import { Screen } from '../src/types';
import { validateSignInReturnUrl } from '../src/lib/signInReturnUrl';

const TOKEN = randomUUID();
const PRIVATE_SENTINEL = 'Explain water & farming? PRIVATE-SENTINEL';
const returnTo = `/dashboard?handoff_id=${TOKEN}`;

describe('guest question sign-in handoff navigation', () => {
  beforeEach(() => {
    router.push.mockClear();
    router.prefetch.mockClear();
  });

  it.each([
    [Screen.SIGN_IN, '/sign-in'],
    [Screen.SIGN_UP, '/sign-up'],
  ] as const)('preserves a validated opaque path for %s', (screen, path) => {
    useNavigation().navigate(screen, { redirect_url: returnTo });
    const destination = router.push.mock.lastCall![0] as string;
    const auth = new URL(destination, 'https://example.test');
    expect(auth.pathname).toBe(path);
    expect(auth.searchParams.get('redirect_url')).toBe(returnTo);
    expect(destination).not.toContain(PRIVATE_SENTINEL);
    expect(router.prefetch).toHaveBeenLastCalledWith(destination);
  });

  it.each([
    `/dashboard?q=${encodeURIComponent(PRIVATE_SENTINEL)}`,
    `/dashboard?draft=${encodeURIComponent(PRIVATE_SENTINEL)}`,
    'https://attacker.example/dashboard?handoff_id=' + TOKEN,
    '//attacker.example/dashboard?handoff_id=' + TOKEN,
    '/dashboard%3Fhandoff_id%3D' + TOKEN,
    '/dashboard?handoff_id=' + TOKEN + '&q=' + encodeURIComponent(PRIVATE_SENTINEL),
  ])('drops unsafe return path %s', (unsafePath) => {
    useNavigation().navigate(Screen.SIGN_IN, { redirect_url: unsafePath });
    const destination = router.push.mock.lastCall![0] as string;
    const auth = new URL(destination, 'https://example.test');
    expect(auth.searchParams.get('redirect_url')).toBe('/dashboard');
    expect(destination).not.toContain(PRIVATE_SENTINEL);
  });

  it.each(['/dashboard/rada?view=saved', '/dashboard/rada?view=following'])(
    'keeps only the intended Rada return path %s through both validation steps',
    (radaPath) => {
      const { navigate } = useNavigation();
      for (const screen of [Screen.SIGN_IN, Screen.SIGN_UP]) {
        navigate(screen, { redirect_url: radaPath });
        const destination = router.push.mock.lastCall![0] as string;
        const redirect = new URL(destination, 'https://example.test').searchParams.get(
          'redirect_url'
        );
        expect(redirect).toBe(radaPath);
        expect(validateSignInReturnUrl(redirect)).toBe(radaPath);
      }
    }
  );

  it.each([
    '//outside.invalid/dashboard/rada?view=saved',
    'https://outside.invalid/dashboard/rada?view=saved',
    '/dashboard/rada?view=following&view=saved',
    '/dashboard/rada?view=saved&next=//outside.invalid',
    '/dashboard/rada?view=latest',
  ])('rejects non-allowlisted Rada destinations: %s', (radaPath) => {
    expect(validateSignInReturnUrl(radaPath)).toBe('/dashboard');
    useNavigation().navigate(Screen.SIGN_IN, { redirect_url: radaPath });
    const destination = router.push.mock.lastCall![0] as string;
    expect(new URL(destination, 'https://example.test').searchParams.get('redirect_url')).toBe(
      '/dashboard'
    );
  });

  it('uses the dashboard default when no redirect is supplied', () => {
    useNavigation().navigate(Screen.SIGN_IN);
    const destination = router.push.mock.lastCall![0] as string;
    expect(new URL(destination, 'https://example.test').searchParams.get('redirect_url')).toBe(
      '/dashboard'
    );
  });
});
