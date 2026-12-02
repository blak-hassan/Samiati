'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { SignIn } from '@clerk/nextjs';
import { isDemoMode } from '@/lib/appMode';
import { validateSignInReturnUrl } from '@/lib/signInReturnUrl';
import LegalLinks from '@/components/legal/LegalLinks';
import { AccountNotice, AccountPage } from '@/components/auth/AccountPage';
import { accountAppearance } from '@/components/auth/accountAppearance';

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInContent />
    </Suspense>
  );
}

function SignInContent() {
  const searchParams = useSearchParams();
  const returnUrl = validateSignInReturnUrl(searchParams.get('redirect_url'));

  if (isDemoMode) {
    return (
      <AccountPage>
        <AccountNotice
          title="Sign in unavailable"
          description="Authentication is not configured for this deployment. Set the Clerk and Convex environment variables to enable sign in."
          href="/"
          action="Back to home"
        />
      </AccountPage>
    );
  }

  return (
    <AccountPage>
      <SignIn
        appearance={accountAppearance}
        routing="path"
        path="/sign-in"
        signUpUrl={`/sign-up?redirect_url=${encodeURIComponent(returnUrl)}`}
        forceRedirectUrl={returnUrl}
      />
      <div className="mt-6">
        <LegalLinks />
      </div>
    </AccountPage>
  );
}
