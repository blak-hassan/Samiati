'use client';

import { usePaginatedQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { changaTaskShortLabel } from '@/lib/changa';
import { Button } from '@/components/ui/button';

export function ContributionHistory({ accountId }: { accountId: string }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.changa.activity.profileHistory,
    { expectedClerkId: accountId },
    { initialNumItems: 10 }
  );
  return (
    <section className="space-y-3" aria-label="Your contributions">
      {results.map((item) => (
        <article
          key={item.id}
          className="space-y-2 rounded-2xl border border-border/70 bg-card p-5 text-card-foreground"
        >
          <h3 className="font-semibold">
            {changaTaskShortLabel(item.type)} &middot; {item.language}
          </h3>
          {item.preview && <p>{item.preview}</p>}
          <p className="capitalize">{item.status.replaceAll('_', ' ')}</p>
          <p className="text-sm">
            Training permission at submission:{' '}
            {item.training === null
              ? 'No recorded permission'
              : item.training
                ? 'Granted'
                : 'Declined'}
          </p>
          {item.feedback.length > 0 && (
            <div>
              <h4 className="font-medium">Reviewer feedback</h4>
              <ul className="list-disc pl-5">
                {item.feedback.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ul>
            </div>
          )}
        </article>
      ))}
      {status === 'Exhausted' && !results.length && <p>Your submissions will appear here.</p>}
      {(status === 'LoadingFirstPage' || status === 'LoadingMore') && (
        <p role="status">Loading contributions...</p>
      )}
      {status === 'CanLoadMore' && (
        <Button onClick={() => loadMore(10)}>Show more contributions</Button>
      )}
    </section>
  );
}
