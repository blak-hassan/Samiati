import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type AccountPageHeaderProps = {
  title: string;
  actions?: ReactNode;
  wide?: boolean;
  backLabel?: string;
} & ({ backHref: string; onBack?: never } | { backHref?: never; onBack: () => void });

export default function AccountPageHeader({
  title,
  actions,
  wide,
  backLabel = 'Back',
  backHref,
  onBack,
}: AccountPageHeaderProps) {
  return (
    <header className="sticky top-[var(--demo-toolbar-offset)] z-30 shrink-0 border-b border-border/70 bg-background/95 backdrop-blur-md">
      <div className="bg-card/35">
        <div
          className={cn(
            'mx-auto flex min-h-16 items-center gap-2 px-4 py-2 sm:gap-3 sm:px-8',
            wide ? 'max-w-6xl' : 'max-w-4xl'
          )}
        >
          {backHref ? (
            <Button variant="ghost" size="icon" asChild className="size-11 rounded-full">
              <Link href={backHref} aria-label={backLabel} title={backLabel}>
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onBack}
              className="size-11 rounded-full"
              aria-label={backLabel === 'Back' ? 'Go back' : backLabel}
              title={backLabel === 'Back' ? 'Go back' : backLabel}
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Button>
          )}
          <h1 className="min-w-0 flex-1 font-editorial text-2xl tracking-tight sm:text-3xl">
            {title}
          </h1>
          {actions && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>
          )}
        </div>
      </div>
    </header>
  );
}
