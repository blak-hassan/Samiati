'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import DemoAuthScreen from '@/demo/DemoAuthScreen';
import { useSearchParams } from 'next/navigation';
import { SignUp } from '@clerk/nextjs';
import { isDemoMode } from '@/lib/appMode';
import { validateSignInReturnUrl } from '@/lib/signInReturnUrl';
import LegalLinks from '@/components/legal/LegalLinks';
import AuthServiceState from '@/components/auth/AuthServiceState';
import { AccountPage } from '@/components/auth/AccountPage';
import { accountAppearance } from '@/components/auth/accountAppearance';

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <AccountPage>
          <p role="status" className="text-center text-sm text-muted-foreground">
            Loading sign-up…
          </p>
        </AccountPage>
      }
    >
      <SignUpContent />
    </Suspense>
  );
}

function SignUpContent() {
  const searchParams = useSearchParams();
  const returnUrl = validateSignInReturnUrl(searchParams.get('redirect_url'));

  if (isDemoMode) {
    return <DemoAuthScreen mode="signup" returnUrl={returnUrl} />;
  }

  return (
    <AccountPage>
      <AuthServiceState>
        <SignUp
          appearance={accountAppearance}
          routing="path"
          path="/sign-up"
          signInUrl={`/sign-in?redirect_url=${encodeURIComponent(returnUrl)}`}
          forceRedirectUrl={returnUrl}
          signInForceRedirectUrl={returnUrl}
        />
      </AuthServiceState>
      <p className="mt-6 text-center text-xs leading-6 text-muted-foreground">
        Samiati is for adults aged 18 and over. By creating an account, you confirm you are at least
        18 and agree to Samiati&apos;s{' '}
        <Link href="/terms-of-service" className="underline underline-offset-4">
          Terms of Service
        </Link>
        . Learn how we handle your information in our{' '}
        <Link href="/privacy-policy" className="underline underline-offset-4">
          Privacy Policy
        </Link>
        .
      </p>
      <div className="mt-3">
        <LegalLinks />
      </div>
    </AccountPage>
  );
}
