'use client';

import type { ReactNode } from 'react';
import { ClerkFailed, ClerkLoaded, ClerkLoading } from '@clerk/nextjs';
import { Button } from '@/components/ui/button';

export default function AuthServiceState({ children }: { children: ReactNode }) {
  return (
    <>
      <ClerkLoading>
        <p role="status" className="text-center text-sm text-muted-foreground">
          Connecting to Samiati sign-in…
        </p>
      </ClerkLoading>
      <ClerkFailed>
        <div className="space-y-3 text-center">
          <p role="alert" className="text-sm text-muted-foreground">
            Samiati couldn&apos;t load sign-in. Check your connection, then retry.
          </p>
          <Button type="button" onClick={() => window.location.reload()}>
            Retry sign-in
          </Button>
        </div>
      </ClerkFailed>
      <ClerkLoaded>{children}</ClerkLoaded>
    </>
  );
}
