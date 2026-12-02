import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, PlugZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { WorkspaceHeading, WorkspaceShell } from './WorkspaceShell';

interface ServiceUnavailableProps {
  feature: string;
  description: string;
  active: 'discover' | 'changa' | 'profile' | 'settings';
}

/** Keeps a local preview useful without inventing live account activity. */
export function ServiceUnavailable({ feature, description }: ServiceUnavailableProps) {
  return (
    <WorkspaceShell>
      <WorkspaceHeading
        title={feature}
        description={description}
        back={
          <Button asChild variant="ghost" size="icon" className="rounded-full">
            <Link href="/dashboard" aria-label="Back to chat">
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
          </Button>
        }
      />
      <Card className="gap-4 p-5 sm:p-6">
        <PlugZap className="size-6 text-primary-ink" aria-hidden="true" />
        <h2 className="font-display text-lg font-semibold">This workspace is not connected yet.</h2>
        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
          This view needs a connected service. No activity, recordings, or contributions are being
          simulated. You can still explore Samiati and change your appearance preferences.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/languages">
              Explore languages
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/settings/appearance">Appearance settings</Link>
          </Button>
        </div>
      </Card>
    </WorkspaceShell>
  );
}
