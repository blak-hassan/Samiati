'use client';

import DemoBilling from '@/demo/DemoBilling';
import PaymentsPaused from '@/components/pricing/PaymentsPaused';
import { isDemoMode } from '@/lib/appMode';

export default function BillingPage() {
  if (isDemoMode) return <DemoBilling />;

  return <PaymentsPaused page="billing" />;
}
