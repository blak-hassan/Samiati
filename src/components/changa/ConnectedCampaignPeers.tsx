'use client';

import { makeFunctionReference } from 'convex/server';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { LockKeyhole, UsersRound } from 'lucide-react';
import { useId, useState } from 'react';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';

type Challenge = { campaignId: Id<'changaCampaigns'>; expectedClerkId: string };
type Own = { joined: boolean; sharing: boolean; alias?: string };
type Activity = Own &
  (
    | {
        status: 'ready';
        sharingAllowed: boolean;
        days: string[];
        peers: { alias: string; counts: number[] }[];
      }
    | { status: 'unavailable' }
  );
const get = makeFunctionReference<'query', Challenge, Activity>('changa/campaignPeers:get');
const setJoined = makeFunctionReference<'mutation', Challenge & { joined: boolean }, Own>(
  'changa/campaignPeers:setJoined'
);
const setSharing = makeFunctionReference<'mutation', Challenge & { sharing: boolean }, Own>(
  'changa/campaignPeers:setSharing'
);
const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });

export function ConnectedCampaignPeers({
  campaignId,
  accountId,
}: {
  campaignId: Id<'changaCampaigns'>;
  accountId: string;
}) {
  return (
    <CampaignPeers
      key={`${campaignId}:${accountId}`}
      campaignId={campaignId}
      expectedClerkId={accountId}
    />
  );
}

function CampaignPeers(props: Challenge) {
  const headingId = useId();
  const { isAuthenticated } = useConvexAuth();
  const activity = useQuery(get, isAuthenticated && props.expectedClerkId ? props : 'skip');
  const join = useMutation(setJoined);
  const share = useMutation(setSharing);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const canShare = activity?.status === 'ready' && activity.sharingAllowed;
  const run = async (action: 'join' | 'leave' | 'share' | 'hide') => {
    if (pending || !activity) return;
    setPending(true);
    setMessage('');
    setError('');
    try {
      if (action === 'join' || action === 'leave') {
        await join({ ...props, joined: action === 'join' });
      } else {
        await share({ ...props, sharing: action === 'share' });
      }
      setConfirm(false);
      setMessage(
        {
          join: 'Joined. Your activity is still private.',
          leave: 'You left the challenge and your activity is hidden.',
          share: 'Future accepted task counts can now be seen by people in this challenge.',
          hide: 'Sharing is off and your alias and counts are hidden.',
        }[action]
      );
    } catch {
      setError('That change could not be saved. Please try again.');
    } finally {
      setPending(false);
    }
  };

  if (!isAuthenticated || !props.expectedClerkId) return null;
  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary-ink">
          <UsersRound size={19} aria-hidden="true" />
        </span>
        <div>
          <h3 id={headingId} className="text-lg font-semibold">
            People in this challenge
          </h3>
          <p className="text-sm text-muted-foreground">
            Only joined members can see opted-in activity.
          </p>
        </div>
      </div>

      {!activity ? (
        <p role="status" className="mt-4 text-sm">
          Loading challenge activity…
        </p>
      ) : null}
      {activity?.status === 'unavailable' ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Challenge activity is not available right now.
        </p>
      ) : null}

      {activity?.status === 'ready' && !activity.joined ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">Joining does not share your own activity.</p>
          <Button
            type="button"
            className="min-h-11"
            disabled={pending}
            onClick={() => void run('join')}
          >
            Join challenge
          </Button>
        </div>
      ) : null}

      {activity?.joined ? (
        <div className="mt-4 space-y-3">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <LockKeyhole size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              {activity.sharing && !canShare
                ? 'Sharing is paused while your profile privacy or this challenge does not allow it.'
                : activity.sharing
                  ? `Sharing on as ${activity.alias ?? 'your challenge alias'}. Only daily counts of accepted tasks submitted after opt-in are shared.`
                  : 'Your activity is private. Your name, profile, answers and recordings are never shown here.'}
            </span>
          </p>
          {confirm && canShare && !activity.sharing ? (
            <div className="space-y-2 rounded-xl border border-border p-3">
              <p className="text-sm">
                Show a new challenge alias and daily counts of future accepted tasks to people who
                joined this challenge. Nothing you submitted before agreeing will appear.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={pending} onClick={() => void run('share')}>
                  Confirm sharing
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => setConfirm(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {activity.sharing ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={pending}
                  onClick={() => void run('hide')}
                >
                  Stop sharing
                </Button>
              ) : canShare ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={pending}
                  onClick={() => setConfirm(true)}
                >
                  Share daily counts
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={pending}
                onClick={() => void run('leave')}
              >
                Leave challenge
              </Button>
            </div>
          )}

          {activity.status === 'ready' && activity.peers.length ? (
            <table className="w-full table-fixed border-separate border-spacing-x-0.5 border-spacing-y-1">
              <caption className="sr-only">
                Accepted task counts by submission day, past seven days (UTC)
              </caption>
              <colgroup>
                <col className="w-[36%]" />
                <col span={7} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className="text-left text-xs font-medium text-muted-foreground">
                    Challenge alias
                  </th>
                  {activity.days.map((day) => (
                    <th
                      key={day}
                      scope="col"
                      className="text-center text-[0.65rem] text-muted-foreground"
                    >
                      <span aria-hidden="true">
                        {weekday.format(new Date(day + 'T00:00:00Z')).slice(0, 1)}
                      </span>
                      <span className="sr-only">{day}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activity.peers.map(({ alias, counts }) => (
                  <tr key={alias}>
                    <th scope="row" className="break-all pr-1 text-left text-xs font-medium">
                      {alias}
                    </th>
                    {counts.map((count, index) => (
                      <td
                        key={activity.days[index]}
                        className="text-center text-xs tabular-nums"
                        aria-label={`${count} accepted tasks`}
                      >
                        <span
                          aria-hidden="true"
                          className={`block rounded-md py-1 ${count ? 'bg-primary/20' : 'bg-muted/60'}`}
                        >
                          {count}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activity.status === 'ready' ? (
            <p className="rounded-xl bg-muted/45 p-3 text-sm text-muted-foreground">
              No other joined members have shared accepted activity this week.
            </p>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      ) : null}
    </section>
  );
}
