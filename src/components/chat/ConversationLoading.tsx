import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

export function ConversationLoading({ children }: { children: ReactNode }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-dvh bg-background px-4 py-6 sm:px-8 sm:py-10"
    >
      <p
        role="status"
        className="mx-auto flex max-w-4xl items-center gap-3 rounded-2xl border border-border/70 bg-card p-5 text-sm text-muted-foreground"
      >
        <Loader2
          className="size-4 shrink-0 text-primary-ink motion-safe:animate-spin"
          aria-hidden="true"
        />
        {children}
      </p>
    </main>
  );
}
