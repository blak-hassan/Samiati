'use client';

import { useAuth } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useEffect, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from '@/hooks/useCurrentUser';
import { isDemoMode } from '@/lib/appMode';

interface AuthGuardProps {
  children: ReactNode;
  fallback?: ReactNode;
}

function LoadingAccount() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-dvh place-items-center bg-background px-4"
    >
      <p role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="size-5 text-primary-ink motion-safe:animate-spin" aria-hidden="true" />
        Loading…
      </p>
    </main>
  );
}

function ClerkAuthGuard({ children }: AuthGuardProps) {
  const { isLoaded } = useAuth();

  if (!isLoaded) return <LoadingAccount />;

  return <AuthProvider>{children}</AuthProvider>;
}

export function AuthGuard({ children, fallback }: AuthGuardProps) {
  if (isDemoMode) {
    return <>{fallback ?? children}</>;
  }
  return <ClerkAuthGuard fallback={fallback}>{children}</ClerkAuthGuard>;
}

interface GuestGuardProps {
  children: ReactNode;
}

function ClerkGuestGuard({ children }: GuestGuardProps) {
  const { userId, isLoaded } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoaded && userId) {
      router.replace('/dashboard');
    }
  }, [isLoaded, userId, router]);

  if (!isLoaded) return <LoadingAccount />;

  if (userId) {
    return null;
  }

  return <>{children}</>;
}

export function GuestGuard({ children }: GuestGuardProps) {
  if (isDemoMode) {
    return <>{children}</>;
  }
  return <ClerkGuestGuard>{children}</ClerkGuestGuard>;
}
