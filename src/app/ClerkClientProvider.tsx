'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps, ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { isDemoMode, clerkPublishableKey } from '@/lib/appMode';

const localization = {
  signIn: {
    start: {
      title: 'Sign in to Samiati',
      titleCombined: 'Sign in or create a Samiati account',
    },
  },
  signUp: {
    start: {
      title: 'Create your Samiati account',
    },
  },
} satisfies NonNullable<ComponentProps<typeof ClerkProvider>['localization']>;

const DemoMockProviders = dynamic(
  () => import('./DemoClerkProvider').then((mod) => mod.DemoMockProviders),
  {
    ssr: false,
    loading: () => (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Loading local demo…
      </p>
    ),
  }
);
const DemoToolbar = dynamic(() => import('@/demo/DemoToolbar'));

/**
 * App-wide Clerk provider.
 *
 * Authentication is not scoped to the dashboard: the sign-in, sign-up and
 * forgot-password routes all render Clerk components and call `useClerk()`.
 * When the provider only lived under `/dashboard`, those routes threw
 * "useClerk can only be used within the <ClerkProvider /> component" — which
 * failed the production build at the prerender step.
 *
 * In demo mode (no Clerk key configured) the provider is loaded dynamically
 * so demo fixtures stay out of live client bundles.
 */
export default function ClerkClientProvider({ children }: { children: ReactNode }) {
  if (isDemoMode) {
    return (
      <DemoMockProviders>
        <div className="demo-session">
          <DemoToolbar />
          {children}
        </div>
      </DemoMockProviders>
    );
  }

  return (
    <ClerkProvider publishableKey={clerkPublishableKey} localization={localization}>
      {children}
    </ClerkProvider>
  );
}
