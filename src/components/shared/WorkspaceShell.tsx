import type { ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export function WorkspaceTopLinks({ showProfile = true }: { showProfile?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        href="/dashboard"
        className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink hover:underline"
      >
        ← Back to chat
      </Link>
      {showProfile && (
        <div className="flex items-center gap-3 text-sm">
          <Link
            href="/dashboard/profile"
            className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground"
          >
            Profile
          </Link>
        </div>
      )}
    </div>
  );
}

export function WorkspaceShell({
  children,
  className,
  contentClassName,
}: {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={cn(
        'min-h-dvh bg-background px-4 py-6 text-foreground sm:px-8 sm:py-10',
        className
      )}
    >
      <div className={cn('mx-auto max-w-4xl space-y-5', contentClassName)}>{children}</div>
    </main>
  );
}

export function WorkspaceHeading({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: string;
  back?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start gap-3">
      {back}
      <div className="min-w-44 flex-1">
        <h1 className="font-editorial text-4xl tracking-tight">{title}</h1>
        {description && (
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {actions}
    </header>
  );
}
