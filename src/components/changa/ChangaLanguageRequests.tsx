'use client';

import { type FormEvent, useState } from 'react';
import { Globe } from 'lucide-react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const input = 'min-h-11 rounded-xl border bg-background px-3 text-sm';
type Role = 'none' | 'contributor' | 'reviewer' | 'both';

export function ChangaLanguageRequests({ accountId }: { accountId: string }) {
  const data = useQuery(api.changa.languageRequests.mine, { expectedClerkId: accountId });
  const submit = useMutation(api.changa.languageRequests.submit);
  const withdraw = useMutation(api.changa.languageRequests.withdraw);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  if (!data || (!data.enabled && !data.requests.length)) return null;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending(true);
    try {
      const result = await submit({
        expectedClerkId: accountId,
        name: String(fields.get('language') ?? ''),
        variety: String(fields.get('variety') ?? ''),
        role: String(fields.get('role') ?? 'none') as Role,
      });
      setStatus(
        result.status === 'existing'
          ? 'You already requested this language and variety.'
          : 'Request received. It does not activate this language in Chat.'
      );
      form.reset();
    } catch {
      setStatus('Could not save the request. Check the language name or try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="gap-3 p-4 sm:p-5">
      <details>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold">
          <Globe className="size-4" aria-hidden /> Request a language
        </summary>
        <p className="mb-3 text-sm text-muted-foreground">
          Help the Changa team see which languages and varieties need support. This does not add a
          language to Chat. Only the team can see grouped requests.
        </p>
        {data.enabled && (
          <form onSubmit={send} className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                Language name
                <input
                  name="language"
                  minLength={2}
                  maxLength={60}
                  autoComplete="off"
                  required
                  className={input}
                />
              </label>
              <label className="grid gap-1 text-sm">
                Variety or dialect (optional)
                <input name="variety" maxLength={60} autoComplete="off" className={input} />
              </label>
            </div>
            <label className="grid gap-1 text-sm">
              I’d like to help as
              <select name="role" className={input}>
                <option value="none">Not now</option>
                <option value="contributor">Contributor</option>
                <option value="reviewer">Reviewer</option>
                <option value="both">Both</option>
              </select>
            </label>
            <Button disabled={pending} type="submit" className="min-h-11 justify-self-start">
              Send request
            </Button>
          </form>
        )}
        {status && (
          <p role="status" className="mt-2 text-sm">
            {status}
          </p>
        )}
        {!!data.requests.length && (
          <ul className="mt-3 space-y-2">
            {data.requests.map((item) => (
              <li
                key={item._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 pl-3"
              >
                <span className="break-all text-sm">
                  {item.name}
                  {item.variety && ' · ' + item.variety}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={async () => {
                    setPending(true);
                    try {
                      await withdraw({ expectedClerkId: accountId, requestId: item._id });
                      setStatus('Request withdrawn.');
                    } catch {
                      setStatus('Could not withdraw this request. Try again.');
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  Withdraw
                </Button>
              </li>
            ))}
          </ul>
        )}
      </details>
    </Card>
  );
}

export function ChangaLanguageRequestSummary({ accountId }: { accountId: string }) {
  const result = useQuery(api.changa.languageRequests.recentForTeam, {
    expectedClerkId: accountId,
  });
  if (!result || (!result.enabled && !result.candidates.length)) return null;
  return (
    <Card className="gap-3 p-4 sm:p-5">
      <h2 className="font-display text-xl font-semibold">Language requests</h2>
      <p className="text-sm text-muted-foreground">
        Private demand and volunteer counts. Use them to choose which language to investigate.
        Nothing here activates Chat or voice.
      </p>
      {result.candidates.length === 0 ? (
        <p className="text-sm">No language requests yet.</p>
      ) : (
        <ul className="divide-y">
          {result.candidates.map((item) => (
            <li key={item.name + ':' + item.variety} className="py-2 text-sm">
              <strong>
                {item.name}
                {item.variety && ' · ' + item.variety}
              </strong>
              <p>
                {item.requests} requested · {item.contributors} contributor interest ·{' '}
                {item.reviewers} reviewer interest
              </p>
            </li>
          ))}
        </ul>
      )}
      {result.truncated && (
        <p className="text-xs text-muted-foreground">Showing the 200 most recent requests only.</p>
      )}
    </Card>
  );
}
