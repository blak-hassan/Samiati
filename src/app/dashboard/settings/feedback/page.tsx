'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import SettingsShell from '@/components/settings/SettingsShell';
import FeedbackBoard from '@/components/settings/FeedbackBoard';
import { useDemoProductFeedback } from '@/hooks/useDemoProductFeedback';
import { useProductFeedback } from '@/hooks/useProductFeedback';
import { isDemoMode } from '@/lib/appMode';
import { FEEDBACK_PATH, feedbackHref, type FeedbackFilters } from '@/lib/productFeedback';
import { PRODUCT_SUPPORT_HREF } from '@/lib/pricing';

const useBoard = isDemoMode ? useDemoProductFeedback : useProductFeedback;

function Board() {
  const router = useRouter();
  const postId = useSearchParams().get('post') || null;
  const [filters, setFilters] = useState<FeedbackFilters>({ sort: 'trending' });
  const data = useBoard(filters, postId);

  return (
    <FeedbackBoard
      data={data}
      filters={filters}
      onFiltersChange={setFilters}
      postId={postId}
      onOpenPost={(id) => router.push(id ? feedbackHref(id) : FEEDBACK_PATH)}
    />
  );
}

export default function FeedbackPage() {
  return (
    <SettingsShell title="Feedback" activeSection="feedback">
      {!isDemoMode && !process.env.NEXT_PUBLIC_CONVEX_URL ? (
        <p role="status" className="text-sm text-muted-foreground">
          The feedback board is offline.{' '}
          <a href={PRODUCT_SUPPORT_HREF} className="font-semibold text-primary-ink underline">
            Email Samiati support
          </a>
        </p>
      ) : (
        <Suspense fallback={<p role="status">Loading feedback…</p>}>
          <Board />
        </Suspense>
      )}
    </SettingsShell>
  );
}
