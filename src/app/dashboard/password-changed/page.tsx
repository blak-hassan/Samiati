import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function PasswordChangedPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-dvh items-center justify-center bg-background px-4 py-6 text-foreground sm:px-8"
    >
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-border/70 bg-card p-5 text-card-foreground sm:p-8">
        <h1 className="font-editorial text-3xl tracking-tight">Password change not verified</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          This page cannot confirm that your password changed. Manage your password through your
          identity provider account controls or use the existing recovery flow.
        </p>
        <Button asChild className="min-h-11 rounded-xl">
          <Link href="/forgot-password">Open account recovery</Link>
        </Button>
      </section>
    </main>
  );
}
