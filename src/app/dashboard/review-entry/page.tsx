'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ValidationRunner from '@/components/changa/ValidationRunner';
import { useNavigation } from '@/hooks/useNavigation';

function ReviewEntryContent() {
  const { goBack } = useNavigation();
  const params = useSearchParams();
  const submissionId = params.get('submissionId') ?? params.get('id') ?? undefined;
  const languageCode = params.get('language') ?? undefined;
  const campaignId = params.get('campaignId') ?? undefined;
  const mode = params.get('mode') === 'moderation' ? 'moderation' : 'review';

  return (
    <ValidationRunner
      mode={mode}
      languageCode={languageCode}
      campaignId={campaignId}
      submissionId={submissionId}
      goBack={goBack}
    />
  );
}

export default function ReviewEntryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8 text-sm text-muted-foreground">
          Loading review workspace…
        </div>
      }
    >
      <ReviewEntryContent />
    </Suspense>
  );
}
