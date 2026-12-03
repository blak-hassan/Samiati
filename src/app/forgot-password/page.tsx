'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AccountNotice, AccountPage } from '@/components/auth/AccountPage';
import { isDemoMode } from '@/lib/appMode';
import { validateSignInReturnUrl } from '@/lib/signInReturnUrl';
import DemoAuthScreen from '@/demo/DemoAuthScreen';

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const returnUrl = validateSignInReturnUrl(searchParams.get('return_url'));
  return isDemoMode ? (
    <DemoAuthScreen mode="recovery" returnUrl={returnUrl} />
  ) : (
    <AccountPage>
      <AccountNotice
        title="Reset your password"
        description={
          isDemoMode
            ? 'Password recovery is unavailable in this preview. Return to Samiati to continue exploring.'
            : 'Open sign in, enter your email, then choose Forgot password to recover your account. If you sign in with a social account, use that provider to recover access.'
        }
        href={isDemoMode ? '/dashboard' : '/sign-in'}
        action={isDemoMode ? 'Back to Samiati' : 'Open account recovery'}
      />
    </AccountPage>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
