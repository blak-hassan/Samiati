'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { Check, Loader2 } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { isDemoMode } from '../../lib/appMode';
import { Button } from '@/components/ui/button';
import DemoInterest from '@/demo/DemoInterest';

function WaitlistCounter({ count }: { count: number | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
      <span className="font-editorial text-5xl tabular-nums tracking-tight text-foreground sm:text-6xl">
        {count === null ? '...' : count.toLocaleString('en-US')}
      </span>
      <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground sm:text-sm">
        registrations
      </span>
    </div>
  );
}

function DemoWaitlist() {
  return <DemoInterest />;
}

function LiveWaitlistSession({
  userId,
  authLoaded,
}: {
  userId: string | null;
  authLoaded: boolean;
}) {
  const countData = useQuery(api.waitlist.queries.getCount);
  const status = useQuery(
    api.waitlist.queries.getStatus,
    authLoaded && userId ? { expectedClerkId: userId } : 'skip'
  );
  const join = useMutation(api.waitlist.mutations.join);
  const [pending, setPending] = useState(false);
  const [hasJoined, setHasJoined] = useState(false);
  const [joinedPosition, setJoinedPosition] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestGeneration = useRef(0);

  useEffect(
    () => () => {
      requestGeneration.current += 1;
    },
    []
  );

  const registrationEnabled = countData?.registrationEnabled === true;
  const joined = authLoaded && (hasJoined || status?.joined === true);
  const position = joinedPosition ?? status?.position ?? null;

  async function handleJoin() {
    if (
      !authLoaded ||
      !userId ||
      !registrationEnabled ||
      pending ||
      joined ||
      status === undefined ||
      status.requiresSignIn
    )
      return;
    const generation = ++requestGeneration.current;
    setPending(true);
    setErrorMessage(null);
    try {
      const result = await join({ expectedClerkId: userId });
      if (requestGeneration.current === generation) {
        setHasJoined(true);
        setJoinedPosition(result.position ?? null);
      }
    } catch (cause) {
      if (requestGeneration.current === generation) {
        const message = cause instanceof Error ? cause.message : '';
        setErrorMessage(
          /limit/i.test(message)
            ? "Registration has reached today's limit. Please check back tomorrow."
            : 'Could not register your account. Check your connection and try again.'
        );
      }
    } finally {
      if (requestGeneration.current === generation) setPending(false);
    }
  }

  let message: string | null = null;
  let signInNeeded = false;
  if (countData === undefined) message = 'Checking waitlist availability...';
  else if (!registrationEnabled) message = 'Account registration is currently closed.';
  else if (!authLoaded || (userId && status === undefined)) message = 'Checking your account...';
  else if (!userId) {
    message =
      'Sign in with a full account to register your interest. You can return here after signing in.';
    signInNeeded = true;
  } else if (status?.requiresSignIn) {
    message = 'A verified full account is required to register. Refresh or sign in to continue.';
    signInNeeded = true;
  }

  return (
    <section
      aria-label="Waitlist"
      className="flex flex-col items-center gap-5 motion-safe:animate-fade-in-up"
    >
      <WaitlistCounter count={countData?.count ?? null} />
      <p className="max-w-md text-center text-sm text-muted-foreground">
        Counts registrations and may include older anonymous entries; it does not represent unique
        people.
      </p>
      {joined ? (
        <div
          role="status"
          className="inline-flex flex-wrap items-center justify-center gap-2.5 rounded-xl border border-success/60 bg-success/10 px-6 py-3.5 text-base font-semibold text-foreground"
        >
          <Check className="size-5 text-success" strokeWidth={3} aria-hidden="true" />
          Your account is registered
          {position !== null && (
            <span className="font-medium text-muted-foreground">
              - #{position.toLocaleString('en-US')}
            </span>
          )}
        </div>
      ) : registrationEnabled && !message ? (
        <Button
          type="button"
          onClick={handleJoin}
          disabled={pending}
          className="min-h-11 rounded-xl px-6"
        >
          {pending ? (
            <>
              <Loader2 className="size-4.5 animate-spin" aria-hidden="true" />
              Registering...
            </>
          ) : (
            'Register account interest'
          )}
        </Button>
      ) : null}
      {message && (
        <p role="status" className="max-w-md text-center text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {signInNeeded && (
        <Button asChild variant="outline" className="min-h-11 rounded-xl">
          <Link href="/sign-in">Sign in or create an account</Link>
        </Button>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="max-w-md rounded-xl border border-destructive/50 bg-destructive/10 px-5 py-3 text-sm font-medium text-destructive"
        >
          {errorMessage}
        </div>
      )}
    </section>
  );
}

function LiveWaitlist() {
  const { userId, isLoaded } = useAuth();
  const { isLoading, isAuthenticated } = useConvexAuth();
  return (
    <LiveWaitlistSession
      key={userId ?? 'signed-out'}
      userId={userId ?? null}
      authLoaded={isLoaded && !isLoading && (!userId || isAuthenticated)}
    />
  );
}

export default function WaitlistHero() {
  if (isDemoMode) return <DemoWaitlist />;
  if (!process.env.NEXT_PUBLIC_CONVEX_URL)
    return (
      <p role="status" className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Account interest registration is unavailable. No registration has been submitted. You can
        continue exploring{' '}
        <Link href="/dashboard" className="text-primary-ink underline">
          Samiati
        </Link>
        .
      </p>
    );
  return <LiveWaitlist />;
}
