'use client';

import React from 'react';
import { AccountNotice, AccountPage } from '@/components/auth/AccountPage';
import { Button } from '@/components/ui/button';
import { isDemoMode } from '../../lib/appMode';
import { Screen } from '../../types';
import DemoPasswordFlow from '@/demo/DemoPasswordFlow';

interface Props {
  screen: Screen;
  navigate: (screen: Screen) => void;
}

const ResetPasswordFlow: React.FC<Props> = ({ screen, navigate }) => {
  if (isDemoMode) return <DemoPasswordFlow screen={screen} />;
  const isDemo = isDemoMode;
  const demoMessage =
    'Password recovery is unavailable in this preview. Return to Samiati to continue exploring.';
  const liveMessage =
    'Open sign in, enter your email, then choose Forgot password to recover your account. If you sign in with a social account, use that provider to recover access.';
  const title =
    screen === Screen.SET_NEW_PASSWORD
      ? 'Continue password recovery'
      : screen === Screen.RESET_LINK_SENT
        ? 'Continue password recovery'
        : screen === Screen.PASSWORD_CHANGED
          ? 'Password change not verified'
          : 'Reset your password';
  const message =
    screen === Screen.PASSWORD_CHANGED
      ? 'This page cannot verify a password change. Use your identity provider account controls or return to the existing recovery flow.'
      : isDemo
        ? demoMessage
        : liveMessage;

  return (
    <AccountPage>
      <AccountNotice
        title={title}
        description={message}
        href={isDemo ? '/dashboard' : '/forgot-password'}
        action={isDemo ? 'Back to Samiati' : 'Open account recovery'}
      >
        {screen !== Screen.FORGOT_PASSWORD && (
          <div>
            <Button type="button" variant="ghost" onClick={() => navigate(Screen.SIGN_IN)}>
              Return to sign in
            </Button>
          </div>
        )}
      </AccountNotice>
    </AccountPage>
  );
};

export default ResetPasswordFlow;
