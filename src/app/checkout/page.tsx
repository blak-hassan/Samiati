'use client';

import DemoBilling from '@/demo/DemoBilling';
import PaymentsPaused from '@/components/pricing/PaymentsPaused';
import { isDemoMode } from '@/lib/appMode';

export default function CheckoutPage() {
  if (isDemoMode) return <DemoBilling checkout />;

  // A proposed plan is not a purchasable SKU. Keep live checkout out of this entry point.
  return <PaymentsPaused page="checkout" />;
}
