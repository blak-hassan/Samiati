import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import SignInPage from '@/app/sign-in/[[...sign-in]]/page';
import SignUpPage from '@/app/sign-up/[[...sign-up]]/page';
import ForgotPasswordPage from '@/app/forgot-password/page';

const auth = vi.hoisted(() => ({
  params: new URLSearchParams(),
  state: 'loaded' as 'loading' | 'loaded' | 'failed',
  signIn: vi.fn(() => null),
  signUp: vi.fn(() => null),
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => auth.params }));
vi.mock('@clerk/nextjs', () => ({
  SignIn: auth.signIn,
  SignUp: auth.signUp,
  ClerkLoading: ({ children }: { children: React.ReactNode }) =>
    auth.state === 'loading' ? children : null,
  ClerkFailed: ({ children }: { children: React.ReactNode }) =>
    auth.state === 'failed' ? children : null,
  ClerkLoaded: ({ children }: { children: React.ReactNode }) =>
    auth.state === 'loaded' ? children : null,
}));
vi.mock('@/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('@/demo/DemoAuthScreen', () => ({ default: () => null }));

describe('auth form handoff', () => {
  it.each([
    ['/dashboard/rada?view=saved', '/dashboard/rada?view=saved'],
    ['/dashboard/settings/account', '/dashboard/settings/account'],
    ['https://outside.invalid/dashboard', '/dashboard'],
  ])(
    'preserves only the validated destination through each auth choice: %s',
    (input, destination) => {
      auth.params = new URLSearchParams({ redirect_url: input });
      const encoded = encodeURIComponent(destination);
      renderToStaticMarkup(<SignInPage />);
      expect(auth.signIn).toHaveBeenLastCalledWith(
        expect.objectContaining({
          forceRedirectUrl: destination,
          signUpForceRedirectUrl: destination,
          signUpUrl: `/sign-up?redirect_url=${encoded}`,
        }),
        undefined
      );

      renderToStaticMarkup(<SignUpPage />);
      expect(auth.signUp).toHaveBeenLastCalledWith(
        expect.objectContaining({
          forceRedirectUrl: destination,
          signInForceRedirectUrl: destination,
          signInUrl: `/sign-in?redirect_url=${encoded}`,
        }),
        undefined
      );

      auth.params = new URLSearchParams({ return_url: input });
      expect(renderToStaticMarkup(<ForgotPasswordPage />)).toContain(
        `href="/sign-in?redirect_url=${encoded}"`
      );
    }
  );
});

it('shows a status or retry rather than leaving either auth route blank', () => {
  try {
    for (const Page of [SignInPage, SignUpPage]) {
      auth.state = 'loading';
      const loading = renderToStaticMarkup(<Page />);
      expect(loading).toContain('role="status"');
      expect(loading).toContain('Connecting to Samiati');
      auth.state = 'failed';
      const failed = renderToStaticMarkup(<Page />);
      expect(failed).toContain('role="alert"');
      expect(failed).toContain('Retry sign-in');
    }
  } finally {
    auth.state = 'loaded';
  }
});
