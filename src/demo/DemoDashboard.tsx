'use client';
import type { ReactNode } from 'react';
import { DemoEcosystemRoute, DEMO_ECOSYSTEM_PATHS } from './ecosystem/DemoEcosystemRoute';
import { BetaFeatureUnavailable } from '@/components/shared/BetaFeatureUnavailable';
import { NATIVE_DEMO_DASHBOARD_PATHS } from './routes';
export { NATIVE_DEMO_DASHBOARD_PATHS } from './routes';

// Keep native offline-capable views and public documents. Every other known
// demo route is intercepted before a connected page can mount SDK hooks.
export default function DemoDashboard({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  if (NATIVE_DEMO_DASHBOARD_PATHS.some((path) => path === pathname)) return children;
  if (DEMO_ECOSYSTEM_PATHS.includes(pathname))
    return <DemoEcosystemRoute pathname={pathname}>{children}</DemoEcosystemRoute>;
  return <BetaFeatureUnavailable feature="This page" unknown />;
}
