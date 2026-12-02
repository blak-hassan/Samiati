'use client';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-dvh place-items-center bg-background px-4 py-6 text-foreground sm:px-8 sm:py-10"
    >
      <Card className="w-full max-w-lg items-start gap-4 p-5 sm:p-6">
        <h1 className="font-editorial text-4xl tracking-tight">Something went wrong</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          An unexpected error happened while loading this page
          {error?.digest ? ` (${error.digest})` : ''}. Please try again.
        </p>
        <Button type="button" onClick={reset}>
          Try again
        </Button>
      </Card>
    </main>
  );
}
