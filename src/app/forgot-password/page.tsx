'use client';

import { AccountNotice, AccountPage } from '@/components/auth/AccountPage';
import { isDemoMode } from '../../lib/appMode';

export default function ForgotPasswordPage() {
  return (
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
