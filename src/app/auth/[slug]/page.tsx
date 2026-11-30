'use client';

import { use } from 'react';
import ResetPasswordFlow from '../../../components/screens/ResetPasswordFlow';
import { useNavigation } from '../../../hooks/useNavigation';
import { Screen } from '../../../types';
import { notFound } from 'next/navigation';

const AUTH_PASSWORD_SCREENS: Readonly<Record<string, Screen>> = {
  'forgot-password': Screen.FORGOT_PASSWORD,
  'reset-link-sent': Screen.RESET_LINK_SENT,
  'set-new-password': Screen.SET_NEW_PASSWORD,
  'password-changed': Screen.PASSWORD_CHANGED,
};

export default function ForgotPasswordPage({ params }: { params: Promise<{ slug: string }> }) {
  const { navigate } = useNavigation();
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;

  if (!Object.hasOwn(AUTH_PASSWORD_SCREENS, slug)) {
    return notFound();
  }
  const screen = AUTH_PASSWORD_SCREENS[slug];

  return <ResetPasswordFlow screen={screen} navigate={navigate} />;
}
