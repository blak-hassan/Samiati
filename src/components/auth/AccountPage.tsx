import type { ReactNode } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export function AccountPage({ children }: { children: ReactNode }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-dvh place-items-center bg-background px-4 py-8 text-foreground sm:px-8 sm:py-12"
    >
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}

export function AccountNotice({
  title,
  description,
  href,
  action,
  children,
}: {
  title: string;
  description: string;
  href: string;
  action: string;
  children?: ReactNode;
}) {
  return (
    <section className="space-y-5 rounded-2xl border border-border/70 bg-card p-5 text-center text-card-foreground sm:p-8">
      <h1 className="font-editorial text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      <Button asChild className="min-h-11 rounded-xl">
        <Link href={href}>{action}</Link>
      </Button>
      {children}
    </section>
  );
}
