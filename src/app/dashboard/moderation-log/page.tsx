'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useNavigation } from '@/hooks/useNavigation';
import ModerationLogScreen from '@/components/screens/ModerationLogScreen';

function ModerationLogPageContent() {
  const { navigate, goBack } = useNavigation();
  const params = useSearchParams();
  const language = params.get('language') ?? undefined;

  return <ModerationLogScreen navigate={navigate} goBack={goBack} initialLanguage={language} />;
}

export default function ModerationLogPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8 text-sm text-muted-foreground">
          Loading moderation history…
        </div>
      }
    >
      <ModerationLogPageContent />
    </Suspense>
  );
}
