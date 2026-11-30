'use client';

import Link from 'next/link';
import React from 'react';
import { Screen } from '../../types';

interface Props {
  navigate: (screen: Screen) => void;
  goBack: () => void;
}

const ChangePasswordScreen: React.FC<Props> = ({ goBack }) => (
  <div className="flex min-h-screen flex-col bg-background-light dark:bg-background-dark">
    <header className="flex items-center p-4">
      <button onClick={goBack} className="p-2 -ml-2 text-stone-900 dark:text-white">
        <span className="material-symbols-outlined">arrow_back</span>
      </button>
      <h2 className="ml-2 flex-1 text-left text-lg font-bold text-stone-900 dark:text-white">
        Change Password
      </h2>
    </header>
    <main className="flex-1 space-y-6 p-4 pt-6">
      <p className="text-stone-600 dark:text-stone-300">
        Manage your password through your identity provider account settings. For a forgotten
        password, continue to the existing account recovery flow.
      </p>
      <Link
        href="/forgot-password"
        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-6 py-3 font-bold text-white"
      >
        Open account recovery
      </Link>
    </main>
    <div className="space-y-3 border-t border-black/5 bg-background-light p-4 dark:border-white/5 dark:bg-background-dark">
      <button
        onClick={goBack}
        className="w-full rounded-xl border border-primary bg-transparent py-4 font-bold text-primary hover:bg-primary/5"
      >
        Back to settings
      </button>
    </div>
  </div>
);

export default ChangePasswordScreen;
