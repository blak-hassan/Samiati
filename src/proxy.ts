import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import type { NextRequest, NextFetchEvent } from 'next/server';
import { shouldAttachClerkMiddleware } from './lib/appMode';

// Define which routes are public (no authentication required)
const publicRoutes = [
  '/',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/feedback',
  '/languages',
  '/onboarding',
  '/pricing',
  '/waitlist',
  '/privacy-policy',
  '/terms-of-service',
];

// Public metadata and the read-only checkout notice are exact exceptions.
const publicUtilityRoutes = new Set(['/robots.txt', '/sitemap.xml', '/checkout']);

// Legacy recovery links must work while signed out. Keep these exact so a
// recovery exception cannot make unrelated /auth pages public.
const publicRecoveryRoutes = new Set([
  '/auth/forgot-password',
  '/auth/reset-link-sent',
  '/auth/set-new-password',
  '/auth/password-changed',
]);

// Routes where guests are allowed with limited permissions
const guestRoutes = ['/dashboard'];

function isPublicRoute(req: NextRequest): boolean {
  const path = req.nextUrl.pathname;
  if (publicRecoveryRoutes.has(path) || publicUtilityRoutes.has(path)) return true;
  // A browser return is informational only. Webhook POST requests stay protected.
  if (path === '/api/paystack/callback' && req.method === 'GET') return true;
  // SMS webhooks are called by Twilio without a Clerk session. The route
  // handler itself verifies the Twilio signature and the shared secret.
  if (path.startsWith('/api/sms/')) {
    return true;
  }
  if (path.startsWith('/api/wiki')) {
    return true;
  }
  return publicRoutes.some((route) =>
    route === '/' ? path === route : path === route || path.startsWith(`${route}/`)
  );
}

function isGuestRoute(req: NextRequest): boolean {
  const path = req.nextUrl.pathname;
  return guestRoutes.some((route) => path === route || path.startsWith(`${route}/`));
}

// Explicit demo never attaches Clerk. Live production configuration is checked
// by next.config.ts before the app builds or starts; development remains usable
// without keys.
const hasClerkCredentials = shouldAttachClerkMiddleware({
  appMode: process.env.NEXT_PUBLIC_APP_MODE,
  clerkSecretKey: process.env.CLERK_SECRET_KEY,
  // Direct public env reference is required for Next.js client/build inlining.
  clerkPublishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
});

const clerk = hasClerkCredentials
  ? clerkMiddleware(async (auth, req: NextRequest) => {
      if (isPublicRoute(req)) {
        return NextResponse.next();
      }
      if (isGuestRoute(req)) {
        return NextResponse.next();
      }
      await auth.protect();
    })
  : null;

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (!clerk) {
    return NextResponse.next();
  }
  return clerk(req, event);
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/__clerk/:path*',
    '/(api|trpc)(.*)',
  ],
};
