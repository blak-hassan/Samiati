import { redirect } from 'next/navigation';
import { isDemoMode } from '@/lib/appMode';
import DemoOnboarding from '@/demo/DemoOnboarding';

export default function OnboardingPage() {
  if (isDemoMode) return <DemoOnboarding />;
  redirect('/dashboard');
}
