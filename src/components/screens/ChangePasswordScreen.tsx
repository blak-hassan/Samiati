'use client';

import Link from 'next/link';
import React from 'react';
import { Screen } from '../../types';
import AccountPageHeader from '@/components/settings/AccountPageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

interface Props {
  navigate: (screen: Screen) => void;
  goBack: () => void;
}

const ChangePasswordScreen: React.FC<Props> = ({ goBack }) => (
  <div className="min-h-dvh bg-background text-foreground">
    <AccountPageHeader title="Change Password" onBack={goBack} />
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
      <Card className="gap-4 p-5 sm:p-6">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Manage your password through your identity provider account settings. For a forgotten
          password, continue to the existing account recovery flow.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild className="min-h-11 rounded-xl">
            <Link href="/forgot-password">Open account recovery</Link>
          </Button>
          <Button type="button" variant="outline" onClick={goBack} className="min-h-11 rounded-xl">
            Back to settings
          </Button>
        </div>
      </Card>
    </main>
  </div>
);

export default ChangePasswordScreen;
