'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ValidationRunner from '@/components/changa/ValidationRunner';
import { useNavigation } from '@/hooks/useNavigation';

function ModerationContent() {
  const { goBack } = useNavigation();
  const params = useSearchParams();
  return (
    <ValidationRunner
      mode="moderation"
      languageCode={params.get('language') ?? undefined}
      campaignId={params.get('campaignId') ?? undefined}
      goBack={goBack}
    />
  );
}

export default function ModerationDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8">Loading the moderation workspace…</div>
      }
    >
      <ModerationContent />
    </Suspense>
  );
}
