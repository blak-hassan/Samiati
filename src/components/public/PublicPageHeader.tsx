import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PublicPageHeader({
  backHref,
  backLabel,
  children,
}: {
  backHref: string;
  backLabel: string;
  children?: ReactNode;
}) {
  return (
    <header className="sticky top-[var(--demo-toolbar-offset)] z-30 border-b border-border/70 bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center gap-2 px-4 sm:px-8">
        <Button asChild variant="ghost" size="icon" className="-ml-2 size-11 rounded-full">
          <Link href={backHref} aria-label={backLabel}>
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>
        </Button>
        {children}
      </div>
    </header>
  );
}
