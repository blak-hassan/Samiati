'use client';

import Link from 'next/link';
import { isDemoMode } from '../../lib/appMode';

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-6">
      <section className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold">Reset your password</h1>
        <p className="text-sm text-muted-foreground">
          {isDemoMode
            ? 'Password recovery is unavailable in this preview. Return to Samiati to continue exploring.'
            : 'Open sign in, enter your email, then choose Forgot password to recover your account. If you sign in with a social account, use that provider to recover access.'}
        </p>
        <Link
          href={isDemoMode ? '/dashboard' : '/sign-in'}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 font-semibold text-primary-foreground"
        >
          {isDemoMode ? 'Back to Samiati' : 'Open account recovery'}
        </Link>
      </section>
    </main>
  );
}
