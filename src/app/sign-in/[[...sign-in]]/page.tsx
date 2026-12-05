'use client';

import { Suspense } from 'react';
import DemoAuthScreen from '@/demo/DemoAuthScreen';
import { useSearchParams } from 'next/navigation';
import { SignIn } from '@clerk/nextjs';
import { isDemoMode } from '@/lib/appMode';
import { validateSignInReturnUrl } from '@/lib/signInReturnUrl';
import LegalLinks from '@/components/legal/LegalLinks';
import AuthServiceState from '@/components/auth/AuthServiceState';
import { AccountPage } from '@/components/auth/AccountPage';
import { accountAppearance } from '@/components/auth/accountAppearance';

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <AccountPage>
          <p role="status" className="text-center text-sm text-muted-foreground">
            Loading sign-in…
          </p>
        </AccountPage>
      }
    >
      <SignInContent />
    </Suspense>
  );
}

function SignInContent() {
  const searchParams = useSearchParams();
  const returnUrl = validateSignInReturnUrl(searchParams.get('redirect_url'));

  if (isDemoMode) {
    return <DemoAuthScreen returnUrl={returnUrl} />;
  }

  return (
    <AccountPage>
      <AuthServiceState>
        <SignIn
          appearance={accountAppearance}
          routing="path"
          path="/sign-in"
          signUpUrl={`/sign-up?redirect_url=${encodeURIComponent(returnUrl)}`}
          forceRedirectUrl={returnUrl}
          signUpForceRedirectUrl={returnUrl}
        />
      </AuthServiceState>
      <div className="mt-6">
        <LegalLinks />
      </div>
    </AccountPage>
  );
}
