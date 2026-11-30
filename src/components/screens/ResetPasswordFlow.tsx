'use client';

import Link from 'next/link';
import React from 'react';
import { isDemoMode } from '../../lib/appMode';
import { Screen } from '../../types';

interface Props {
  screen: Screen;
  navigate: (screen: Screen) => void;
}

const ResetPasswordFlow: React.FC<Props> = ({ screen, navigate }) => {
  const isDemo = isDemoMode;
  const demoMessage =
    'Password recovery is unavailable in this preview. Return to Samiati to continue exploring.';
  const liveMessage =
    'Open sign in, enter your email, then choose Forgot password to recover your account. If you sign in with a social account, use that provider to recover access.';
  const title =
    screen === Screen.SET_NEW_PASSWORD
      ? 'Continue password recovery'
      : screen === Screen.RESET_LINK_SENT
        ? 'Continue password recovery'
        : screen === Screen.PASSWORD_CHANGED
          ? 'Password change not verified'
          : 'Reset your password';
  const message =
    screen === Screen.PASSWORD_CHANGED
      ? 'This page cannot verify a password change. Use your identity provider account controls or return to the existing recovery flow.'
      : isDemo
        ? demoMessage
        : liveMessage;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-6">
      <section className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground">{message}</p>
        <Link
          href={isDemo ? '/dashboard' : '/forgot-password'}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 font-semibold text-primary-foreground"
        >
          {isDemo ? 'Back to Samiati' : 'Open account recovery'}
        </Link>
        {screen !== Screen.FORGOT_PASSWORD && (
          <button
            type="button"
            onClick={() => navigate(Screen.SIGN_IN)}
            className="block w-full text-sm font-medium text-primary hover:underline"
          >
            Return to sign in
          </button>
        )}
      </section>
    </main>
  );
};

export default ResetPasswordFlow;
