'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { SignUp } from '@clerk/nextjs';
import { isDemoMode } from '@/lib/appMode';
import { validateSignInReturnUrl } from '@/lib/signInReturnUrl';
import LegalLinks from '@/components/legal/LegalLinks';
import { AccountNotice, AccountPage } from '@/components/auth/AccountPage';
import { accountAppearance } from '@/components/auth/accountAppearance';

export default function SignUpPage() {
  return (
    <Suspense fallback={null}>
      <SignUpContent />
    </Suspense>
  );
}

function SignUpContent() {
  const searchParams = useSearchParams();
  const returnUrl = validateSignInReturnUrl(searchParams.get('redirect_url'));

  if (isDemoMode) {
    return (
      <AccountPage>
        <AccountNotice
          title="Sign up unavailable"
          description="Authentication is not configured for this deployment. Set the Clerk and Convex environment variables to enable sign up."
          href="/"
          action="Back to home"
        />
      </AccountPage>
    );
  }

  return (
    <AccountPage>
      <SignUp
        appearance={accountAppearance}
        routing="path"
        path="/sign-up"
        signInUrl={`/sign-in?redirect_url=${encodeURIComponent(returnUrl)}`}
        forceRedirectUrl={returnUrl}
      />
      <p className="mt-6 text-center text-xs leading-6 text-muted-foreground">
        Samiati is for adults aged 18 and over. By creating an account, you confirm you are at least
        18 and agree to Samiati&apos;s{' '}
        <Link href="/terms-of-service" className="underline underline-offset-4">
          Terms of Service
        </Link>
        . Learn how we handle your information in our Privacy Policy.
      </p>
      <div className="mt-3">
        <LegalLinks />
      </div>
    </AccountPage>
  );
}
