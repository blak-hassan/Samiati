'use client';

import { Screen } from '@/types';
import { Button } from '@/components/ui/button';
import { Lock } from 'lucide-react';

interface SignInPromptProps {
  feature: string;
  description?: string;
  navigate: (screen: Screen) => void;
}

export default function SignInPrompt({ feature, description, navigate }: SignInPromptProps) {
  return (
    <div className="mx-auto max-w-xl px-4 py-6 sm:px-8 sm:py-10">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/70 bg-card p-5 text-center sm:p-6">
        <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary-ink">
          <Lock className="size-5" aria-hidden="true" />
        </div>
        <h2 className="font-editorial text-3xl tracking-tight">Sign in to {feature}</h2>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
          {description || `Join Samiati to ${feature} and connect with the community.`}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={() => navigate(Screen.SIGN_IN)}>
            Sign In
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate(Screen.SIGN_UP)}>
            Create Account
          </Button>
        </div>
      </div>
    </div>
  );
}
