export function resolveDemoMode(environment: {
  nodeEnv?: string;
  appMode?: string;
  convexUrl?: string;
  clerkPublishableKey?: string;
}): boolean {
  if (environment.appMode === 'demo') return true;
  if (environment.appMode === 'live') return false;

  // Production must never silently switch to mock identity because a live
  // deployment is missing browser configuration. The build preflight rejects
  // absent/invalid mode before this path can ship.
  if (environment.nodeEnv === 'production') return false;

  return !environment.convexUrl || !environment.clerkPublishableKey?.startsWith('pk_');
}

export function shouldAttachClerkMiddleware(environment: {
  appMode?: string;
  clerkSecretKey?: string;
  clerkPublishableKey?: string;
}): boolean {
  if (environment.appMode === 'demo') return false;
  return !!environment.clerkSecretKey && !!environment.clerkPublishableKey;
}

export const isDemoMode = resolveDemoMode({
  nodeEnv: process.env.NODE_ENV,
  appMode: process.env.NEXT_PUBLIC_APP_MODE,
  // Keep direct references so Next.js can inline public configuration.
  convexUrl: process.env.NEXT_PUBLIC_CONVEX_URL,
  clerkPublishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
});

export const clerkPublishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';
