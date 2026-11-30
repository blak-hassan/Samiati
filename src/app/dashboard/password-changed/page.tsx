import Link from 'next/link';

export default function PasswordChangedPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-6">
      <section className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold">Password change not verified</h1>
        <p className="text-sm text-muted-foreground">
          This page cannot confirm that your password changed. Manage your password through your
          identity provider account controls or use the existing recovery flow.
        </p>
        <Link
          href="/forgot-password"
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 font-semibold text-primary-foreground"
        >
          Open account recovery
        </Link>
      </section>
    </main>
  );
}
