'use client';

import { Suspense } from 'react';
import Link from 'next/link';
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
          description="You're exploring a local preview. Sign in and saved account history are unavailable here. You can still try the chat interface or register interest in account access."
          href="/"
          action="Back to home"
        >
          <Link
            href="/waitlist"
            className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink hover:underline"
          >
            Register interest in account access
          </Link>
        </AccountNotice>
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
