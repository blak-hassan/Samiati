'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { Check, Loader2 } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { isDemoMode } from '../../lib/appMode';

function WaitlistCounter({ count }: { count: number | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
      <span className="font-display text-5xl font-extrabold tabular-nums tracking-tight text-foreground sm:text-6xl">
        {count === null ? '...' : count.toLocaleString('en-US')}
      </span>
      <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground sm:text-sm">
        registrations
      </span>
    </div>
  );
}

function DemoWaitlist() {
  return (
    <p
      role="status"
      className="mx-auto mt-6 max-w-sm text-center text-sm leading-relaxed text-muted-foreground"
    >
      Waitlist registration is unavailable in this preview. No registration has been submitted. You
      can still explore Samiati and try the chat interface.
    </p>
  );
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
      className="mt-4 flex animate-fade-in-up flex-col items-center gap-6"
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
        <button
          type="button"
          onClick={handleJoin}
          disabled={pending}
          className="inline-flex min-h-11 items-center gap-2.5 rounded-xl bg-primary px-8 py-3.5 text-base font-bold text-primary-foreground transition-colors duration-200 hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? (
            <>
              <Loader2 className="size-4.5 animate-spin" aria-hidden="true" />
              Registering...
            </>
          ) : (
            'Register account interest'
          )}
        </button>
      ) : null}
      {message && (
        <p role="status" className="max-w-md text-center text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {signInNeeded && (
        <Link className="text-sm font-semibold text-primary hover:underline" href="/sign-in">
          Sign in or create an account
        </Link>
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
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) return <DemoWaitlist />;
  return <LiveWaitlist />;
}
