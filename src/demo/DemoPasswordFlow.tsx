'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AccountPage } from '@/components/auth/AccountPage';
import { Button } from '@/components/ui/button';
import { Screen } from '@/types';

export default function DemoPasswordFlow({ screen }: { screen: Screen }) {
  const [complete, setComplete] = useState(false);
  const isConfirmation = screen === Screen.PASSWORD_CHANGED || complete;
  const next =
    screen === Screen.FORGOT_PASSWORD ? '/auth/reset-link-sent' : '/auth/set-new-password';
  return (
    <AccountPage>
      <section className="space-y-5 rounded-2xl border border-border bg-card p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary-ink">
          Local simulation
        </p>
        <h1 className="font-editorial text-3xl">
          {isConfirmation
            ? 'Demo recovery complete'
            : screen === Screen.SET_NEW_PASSWORD
              ? 'Try the password update step'
              : 'Demo account recovery'}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Sample account: amina@example.test. No real password is collected or changed, and no
          recovery email is sent.
        </p>
        {isConfirmation ? (
          <p role="status">
            The simulated recovery journey is complete. Continue to the demo sign-in screen to test
            returning to your account.
          </p>
        ) : screen === Screen.SET_NEW_PASSWORD ? (
          <Button className="min-h-11" onClick={() => setComplete(true)}>
            Simulate password update
          </Button>
        ) : (
          <Button asChild className="min-h-11">
            <Link href={next}>
              {screen === Screen.FORGOT_PASSWORD
                ? 'Simulate recovery request'
                : 'Continue simulated recovery'}
            </Link>
          </Button>
        )}
        <div className="flex flex-wrap gap-4 text-sm">
          <Link
            className="inline-flex min-h-11 items-center text-primary-ink underline"
            href="/sign-in"
          >
            Demo sign in
          </Link>
          <Link
            className="inline-flex min-h-11 items-center text-primary-ink underline"
            href="/dashboard"
          >
            Back to Samiati
          </Link>
        </div>
      </section>
    </AccountPage>
  );
}
