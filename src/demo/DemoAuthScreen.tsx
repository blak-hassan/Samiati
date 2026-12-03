'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AccountPage } from '@/components/auth/AccountPage';
import { useUser } from '@/app/MockProviders';
import { signInDemo } from './identity';

export default function DemoAuthScreen({
  mode = 'signin',
  returnUrl = '/dashboard',
}: {
  mode?: 'signin' | 'signup' | 'recovery';
  returnUrl?: string;
}) {
  const router = useRouter();
  const { setDemoProfile } = useUser();
  const [email, setEmail] = useState('amina@example.test');
  const [name, setName] = useState('Amina Njeri');
  const [complete, setComplete] = useState(false);
  const title =
    mode === 'recovery'
      ? 'Try account recovery'
      : mode === 'signup'
        ? 'Create a demo account'
        : 'Sign in to the demo';
  return (
    <AccountPage>
      <section className="space-y-5 rounded-2xl border border-border/70 bg-card p-6 text-card-foreground">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary-ink">
          Local simulation
        </p>
        <h1 className="font-editorial text-3xl">{title}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Use fictional details to test the journey. No password, email or real account service is
          used.
        </p>
        {complete ? (
          <div role="status" className="space-y-3">
            <p>Recovery step complete for {email}. No recovery email was sent in demo mode.</p>
            <Button asChild className="min-h-11">
              <Link href={`/sign-in?redirect_url=${encodeURIComponent(returnUrl)}`}>
                Continue to sign in
              </Link>
            </Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (mode === 'recovery') {
                setComplete(true);
                return;
              }
              if (mode === 'signup') setDemoProfile({ name: name.trim() || 'Amina Njeri' });
              signInDemo(email);
              router.push(
                mode === 'signup' && returnUrl === '/dashboard' ? '/onboarding' : returnUrl
              );
            }}
          >
            {mode === 'signup' && (
              <label className="block space-y-2 text-sm">
                Display name
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={80}
                  autoComplete="off"
                />
              </label>
            )}
            <label className="block space-y-2 text-sm">
              Demo email
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                maxLength={254}
                autoComplete="off"
              />
            </label>
            <Button type="submit" className="min-h-11 w-full">
              {mode === 'recovery'
                ? 'Simulate recovery'
                : mode === 'signup'
                  ? 'Create local demo account'
                  : 'Continue as demo account'}
            </Button>
          </form>
        )}
        <nav className="flex flex-wrap gap-2 border-t border-border/60 pt-4 text-sm">
          <Button asChild variant="outline" size="sm" className="min-h-11 rounded-xl">
            <Link
              href={
                mode === 'signup'
                  ? `/sign-in?redirect_url=${encodeURIComponent(returnUrl)}`
                  : `/sign-up?redirect_url=${encodeURIComponent(returnUrl)}`
              }
            >
              {mode === 'signup' ? 'Sign in instead' : 'Create account'}
            </Link>
          </Button>
          {mode !== 'recovery' && (
            <Button asChild variant="outline" size="sm" className="min-h-11 rounded-xl">
              <Link href={`/forgot-password?return_url=${encodeURIComponent(returnUrl)}`}>
                Account recovery
              </Link>
            </Button>
          )}
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="min-h-11 rounded-xl text-primary-ink"
          >
            <Link href="/dashboard">Back to chat</Link>
          </Button>
        </nav>
      </section>
    </AccountPage>
  );
}
