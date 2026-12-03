'use client';

import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { getDashboardRouteDecision } from '../../lib/betaRoutes';
import { BetaFeatureUnavailable } from './BetaFeatureUnavailable';
import { ServiceUnavailable } from './ServiceUnavailable';
import LocalChangaPreview from '../changa/LocalChangaPreview';
import { isDemoMode } from '@/lib/appMode';
const DemoDashboard = dynamic(() => import('@/demo/DemoDashboard'));

/** Resolve the route policy before React mounts any page-owned hooks or SDKs. */
export function DashboardAvailability({ children }: { children: ReactNode }) {
  const pathname = usePathname()?.replace(/\/$/, '');
  if (isDemoMode)
    return <DemoDashboard pathname={pathname ?? '/dashboard'}>{children}</DemoDashboard>;
  const decision = getDashboardRouteDecision(pathname ?? '');
  if (decision.kind === 'changa-preview') {
    return <LocalChangaPreview view={decision.view} />;
  }

  if (decision.kind === 'deferred') {
    return <BetaFeatureUnavailable feature={decision.feature} />;
  }
  if (decision.kind === 'unknown') {
    return <BetaFeatureUnavailable feature="This page" unknown />;
  }
  // The demo language editor uses browser storage and needs no account SDK.
  if (
    !process.env.NEXT_PUBLIC_CONVEX_URL &&
    (pathname === '/dashboard/edit-profile' ||
      (pathname === '/dashboard/settings/languages' && !isDemoMode))
  ) {
    return (
      <ServiceUnavailable
        feature="Profile settings"
        description="Your saved profile and languages need a connected account service to load and save changes."
        active="profile"
      />
    );
  }
  return children;
}
