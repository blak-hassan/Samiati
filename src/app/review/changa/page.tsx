import { notFound } from 'next/navigation';
import ChangaWorkshop from '@/components/changa/ChangaWorkshop';

export default function ReviewChangaPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== 'demo') notFound();
  return <ChangaWorkshop />;
}
