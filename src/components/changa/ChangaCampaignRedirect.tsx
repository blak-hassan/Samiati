'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { WorkspaceShell } from '@/components/shared/WorkspaceShell';
import { ChangaSectionNav } from '@/components/changa/ChangaSectionNav';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

function RedirectContent({
  propose = false,
  title = 'Opening Changa Campaigns…',
  actionLabel = 'Continue to Campaigns',
}: {
  propose?: boolean;
  title?: string;
  actionLabel?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParams = new URLSearchParams();
  const language = searchParams.get('language');
  const campaignId = searchParams.get('campaignId') ?? searchParams.get('id');
  if (language) nextParams.set('language', language);
  if (campaignId && !propose) nextParams.set('campaignId', campaignId);
  if (propose) nextParams.set('propose', '1');
  const query = nextParams.toString();
  const destination = query
    ? `/dashboard/changa-campaigns?${query}`
    : '/dashboard/changa-campaigns';

  useEffect(() => {
    router.replace(destination);
  }, [destination, router]);

  return (
    <WorkspaceShell contentClassName="max-w-lg space-y-5">
      <ChangaSectionNav pathname="/dashboard/changa-campaigns" />
      <Card className="gap-4 p-6 text-center">
        <h1 className="text-xl font-semibold">Challenges live in Changa Campaigns</h1>
        <p role="status" className="text-sm text-muted-foreground">
          {title}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild className="min-h-11">
            <Link href={destination}>{actionLabel}</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/changa">Back to Changa</Link>
          </Button>
        </div>
      </Card>
    </WorkspaceShell>
  );
}

export default function ChangaCampaignRedirect(props: {
  propose?: boolean;
  title?: string;
  actionLabel?: string;
}) {
  return (
    <Suspense
      fallback={
        <main id="main-content" tabIndex={-1} className="p-8" role="status">
          Opening Changa Campaigns…
        </main>
      }
    >
      <RedirectContent {...props} />
    </Suspense>
  );
}
