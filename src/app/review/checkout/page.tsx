import { notFound } from 'next/navigation';
import PaymentsPaused from '@/components/pricing/PaymentsPaused';

export default function ReviewCheckoutPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== 'demo') notFound();
  return <PaymentsPaused page="checkout" />;
}
