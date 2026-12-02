'use client';

import React from 'react';
import { Screen } from '@/types';
import ChallengeWinnersScreen from '@/components/screens/ChallengeWinnersScreen';
import { useNavigation } from '@/hooks/useNavigation';

export default function ChallengeWinnersPage() {
  const { navigate, goBack } = useNavigation();

  return (
    <ChallengeWinnersScreen
      navigate={navigate}
      goBack={goBack}
      onViewProfile={(user) => navigate(Screen.PROFILE, { user })}
    />
  );
}
