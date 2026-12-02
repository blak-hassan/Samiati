'use client';

import { useState, useSyncExternalStore } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import { Check, Loader2 } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { isDemoMode } from '@/lib/appMode';
import { getVisitorId, readVisitorId, subscribeToVisitorId } from '@/lib/visitorId';

function WaitlistSession({ userId }: { userId: string | null }) {
  const visitorId = useSyncExternalStore(subscribeToVisitorId, readVisitorId, () => null);
  const status = useQuery(
    api.waitlist.queries.getMusheneeStatus,
    userId ? { expectedClerkId: userId } : visitorId ? { visitorId } : 'skip'
  );
  const join = useMutation(api.waitlist.mutations.joinMushenee);
  const [joinedCount, setJoinedCount] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const count = status?.joined ? Math.max(status.count, joinedCount ?? 0) : joinedCount;

  async function handleJoin() {
    if (pending || count !== null) return;
    const browserId = userId ? null : getVisitorId();
    const identity = userId
      ? { expectedClerkId: userId }
      : browserId
        ? { visitorId: browserId }
        : null;
    if (!identity) {
      setError('Allow browser storage or sign in to join the waitlist.');
      return;
    }

    setPending(true);
    setError('');
    try {
      const result = await join(identity);
      setJoinedCount(result.count);
    } catch (cause) {
      setError(
        cause instanceof ConvexError && cause.data === 'GUEST_LIMIT_REACHED'
          ? 'Guest registrations are full for today. Try again tomorrow or sign in to join.'
          : 'Could not join the waitlist. Please try again.'
      );
    } finally {
      setPending(false);
    }
  }

  if (count !== null) {
    return (
      <div role="status" className="space-y-2">
        <p className="inline-flex items-center gap-2 font-semibold">
          <Check className="size-5 text-primary" aria-hidden="true" />
          You’re on the waitlist!
        </p>
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold tabular-nums text-foreground">
            {count.toLocaleString('en-KE')}
          </span>{' '}
          {count === 1 ? 'registration' : 'registrations'} on the Mushenee waitlist
        </p>
      </div>
    );
  }

  const checking = Boolean(userId || visitorId) && status === undefined;
  return (
    <div className="space-y-3">
      <Button
        type="button"
        onClick={handleJoin}
        disabled={checking || pending}
        size="lg"
        className="min-h-11"
      >
        {pending && <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />}
        {pending ? 'Joining…' : 'Join waitlist'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function LiveWaitlist() {
  const { userId, isLoaded } = useAuth();
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (!isLoaded || isLoading || Boolean(userId) !== isAuthenticated) {
    return (
      <Button type="button" disabled size="lg" className="min-h-11">
        Join waitlist
      </Button>
    );
  }
  return <WaitlistSession key={userId ?? 'guest'} userId={userId ?? null} />;
}

export default function MusheneeWaitlist() {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <div className="space-y-3">
        <Button type="button" disabled size="lg" className="min-h-11">
          Join waitlist
        </Button>
        <p className="text-sm text-muted-foreground">
          Registration is unavailable in this preview.
        </p>
      </div>
    );
  }
  return <LiveWaitlist />;
}
