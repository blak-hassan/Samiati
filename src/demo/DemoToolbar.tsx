'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { RotateCcw, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { resetAllDemoData } from './reset';
import { CHAT_HANDOFF_STORAGE_KEY } from '@/lib/chatHandoff';
import { useUser } from '@/app/MockProviders';

export default function DemoToolbar() {
  const pathname = usePathname()?.replace(/\/$/, '');
  const { isSignedIn } = useUser();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  if (pathname === '/dashboard/feed' || pathname === '/dashboard/coming-soon') return null;
  return (
    <>
      <div
        className="sticky top-0 z-50 flex h-12 items-center gap-2 border-b border-primary/30 bg-background px-3 text-xs sm:px-5"
        aria-label="Demo testing controls"
      >
        <FlaskConical className="size-4 shrink-0 text-primary-ink" aria-hidden="true" />
        <span className="font-semibold">Demo data</span>
        <span className="hidden text-muted-foreground sm:inline">
          Fictional people and activity. Changes stay in this browser.
        </span>
        <Link
          href={isSignedIn ? '/dashboard/settings/account' : '/sign-in'}
          className="ml-auto inline-flex min-h-11 items-center px-2 font-medium text-primary-ink hover:underline"
        >
          {isSignedIn ? 'Demo account' : 'Demo sign in'}
        </Link>
        <Button variant="ghost" className="min-h-11 px-2 text-xs" onClick={() => setOpen(true)}>
          <RotateCcw className="size-3.5" />
          Reset
        </Button>
      </div>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset the demo?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes local test chats, saved stories and community changes, then restores the
              sample data. Your real account and appearance preferences are untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep testing</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                try {
                  resetAllDemoData(localStorage);
                  sessionStorage.removeItem(CHAT_HANDOFF_STORAGE_KEY);
                  window.location.replace('/dashboard');
                } catch {
                  setError('Browser storage is unavailable. Allow local storage and try again.');
                }
              }}
            >
              Reset demo data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
