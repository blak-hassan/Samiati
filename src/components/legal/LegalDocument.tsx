'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  CircleHelp,
  Mail,
  Printer,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type { LegalDocumentData } from './types';

interface Props {
  document: LegalDocumentData;
  goBack?: () => void;
}

const focusStyle =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

export default function LegalDocument({ document, goBack }: Props) {
  const Icon = document.kind === 'privacy' ? ShieldCheck : Scale;
  const helpSection =
    document.kind === 'privacy'
      ? {
          id: 'rights-and-controls',
          title: 'Your information, your choices',
          description:
            'Learn how to request access, correction, export, deletion, or withdrawal of a Changa contribution permission.',
          linkLabel: 'Review your privacy rights',
        }
      : {
          id: 'cancellations-and-refunds',
          title: 'Questions about your plan?',
          description:
            'Review the cancellation and first-payment refund conditions, or contact us about a payment problem.',
          linkLabel: 'Review billing terms',
        };

  const contents = (
    <ol className="space-y-1.5">
      {document.sections.map((section, index) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className={`flex gap-3 rounded-md px-2 py-1.5 text-sm leading-5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${focusStyle}`}
          >
            <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span>{section.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="legal-document min-h-dvh bg-background text-foreground">
      <a
        href="#main-content"
        className={`sr-only fixed top-4 left-4 z-50 rounded-xl bg-card px-4 py-3 text-sm text-card-foreground focus:not-sr-only ${focusStyle}`}
      >
        Skip to policy content
      </a>

      <header className="legal-header sticky top-0 z-20 border-b border-border/70 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            {goBack ? (
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className={`grid size-11 place-items-center rounded-full transition-colors hover:bg-muted ${focusStyle}`}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </button>
            ) : null}
            <Link
              href="/"
              aria-label="Samiati home"
              className={`rounded-sm font-display text-2xl font-bold tracking-tight ${focusStyle}`}
            >
              Samiati<span className="text-primary-ink">.</span>
            </Link>
            <span className="hidden border-l border-border/70 pl-3 text-xs font-medium uppercase tracking-widest text-muted-foreground sm:block">
              Legal
            </span>
          </div>

          <nav
            aria-label="Legal documents"
            className="flex flex-wrap gap-1 text-xs font-semibold sm:text-sm"
          >
            {[
              {
                kind: 'privacy',
                href: goBack ? '/dashboard/privacy-policy' : '/privacy-policy',
                label: 'Privacy Policy',
              },
              {
                kind: 'terms',
                href: goBack ? '/dashboard/terms-of-service' : '/terms-of-service',
                label: 'Terms of Service',
              },
            ].map((item) => (
              <Link
                key={item.kind}
                href={item.href}
                replace={Boolean(goBack)}
                aria-current={document.kind === item.kind ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center rounded-xl px-3 transition-colors ${focusStyle} ${
                  document.kind === item.kind
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-8 pb-12 outline-none sm:px-8 sm:pt-12"
      >
        <div className="max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary-ink">
            <Icon className="size-4" aria-hidden="true" />
            Our commitment to you
          </div>
          <h1 className="font-editorial text-4xl tracking-tight sm:text-5xl lg:text-6xl">
            {document.title}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-muted-foreground sm:text-lg">
            {document.description}
          </p>
          <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3 text-xs leading-6 sm:text-sm">
            <div>
              <dt className="inline text-muted-foreground">Last updated: </dt>
              <dd className="inline font-medium">
                <time dateTime={document.updatedAt}>{formatDate(document.updatedAt)}</time>
              </dd>
            </div>
            <div>
              <dt className="inline text-muted-foreground">Effective: </dt>
              <dd className="inline font-medium">
                <time dateTime={document.effectiveDate}>{formatDate(document.effectiveDate)}</time>
              </dd>
            </div>
          </dl>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              onClick={() => window.print()}
              className={`legal-print-button inline-flex min-h-11 items-center gap-2 rounded-xl border border-border/70 bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted ${focusStyle}`}
            >
              <Printer className="size-4" aria-hidden="true" />
              Print or save as PDF
            </button>
            <a
              href="mailto:hasb8882@gmail.com"
              className={`inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-foreground underline decoration-primary/70 underline-offset-4 hover:decoration-current ${focusStyle}`}
            >
              <Mail className="size-4" aria-hidden="true" />
              Contact Samiati
            </a>
          </div>
        </div>

        <section
          aria-labelledby="legal-overview"
          className="legal-overview my-10 rounded-2xl border border-border/70 bg-card p-5 sm:my-12 sm:p-8"
        >
          <h2 id="legal-overview" className="font-display text-xl font-semibold">
            At a glance
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            A quick guide. Please read the full {document.kind === 'privacy' ? 'policy' : 'terms'}{' '}
            below for the details.
          </p>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {document.highlights.map((highlight) => (
              <div key={highlight.title} className="border-l-2 border-ring/50 pl-4">
                <h3 className="text-sm font-semibold">{highlight.title}</h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  {highlight.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="grid items-start gap-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-16">
          <aside className="legal-sidebar space-y-5 lg:sticky lg:top-28">
            <nav aria-label="Table of contents" className="hidden lg:block">
              <h2 className="mb-4 px-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                On this page
              </h2>
              <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto pr-2">{contents}</div>
            </nav>
            <details className="rounded-2xl border border-border/70 bg-card p-4 lg:hidden">
              <summary className={`cursor-pointer rounded-sm text-sm font-semibold ${focusStyle}`}>
                On this page
              </summary>
              <nav aria-label="Table of contents" className="mt-4">
                {contents}
              </nav>
            </details>
            <section
              aria-labelledby="legal-help-heading"
              className="legal-help rounded-2xl border border-border/70 bg-card p-5"
            >
              <div className="flex items-center gap-2 text-primary-ink">
                <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
                <h2 id="legal-help-heading" className="text-sm font-semibold">
                  Need help?
                </h2>
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold">{helpSection.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {helpSection.description}
              </p>
              <div className="mt-4 space-y-3 text-sm font-semibold">
                <a
                  href={`#${helpSection.id}`}
                  className={`flex items-center justify-between gap-3 rounded-sm text-primary-ink ${focusStyle}`}
                >
                  {helpSection.linkLabel}
                  <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
                </a>
                <a
                  href="mailto:hasb8882@gmail.com"
                  className={`flex items-center gap-2 rounded-sm text-muted-foreground hover:text-foreground ${focusStyle}`}
                >
                  <Mail className="size-4 shrink-0" aria-hidden="true" />
                  Email support
                </a>
              </div>
            </section>
          </aside>

          <article aria-label={document.title} className="legal-article min-w-0 max-w-3xl">
            {document.sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                className="scroll-mt-36 border-b border-border/70 pb-9 not-first:pt-9 last:border-b-0 lg:scroll-mt-28"
              >
                <h2
                  id={`${section.id}-heading`}
                  className="mb-5 flex gap-3 font-display text-xl font-semibold leading-8 sm:text-2xl"
                >
                  <span className="pt-0.5 text-sm font-medium tabular-nums text-primary-ink">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span>{section.title}</span>
                </h2>
                <div className="space-y-4 overflow-x-auto text-sm leading-7 text-muted-foreground sm:text-[15px] sm:leading-8 [&_a]:rounded-sm [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:decoration-primary/70 [&_a]:underline-offset-4 [&_a:hover]:decoration-current [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4 [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-foreground [&_li]:pl-1 [&_li+li]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold [&_strong]:text-foreground [&_table]:w-full [&_table]:min-w-md [&_table]:text-left [&_td]:border-b [&_td]:border-border/70 [&_td]:px-3 [&_td]:py-3 [&_td]:align-top [&_th]:border-b [&_th]:border-border [&_th]:px-3 [&_th]:py-3 [&_th]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
                  {section.content}
                </div>
              </section>
            ))}
            <a
              href="#main-content"
              className={`mt-6 inline-flex items-center gap-2 rounded-sm text-sm font-semibold text-foreground underline decoration-primary/70 underline-offset-4 ${focusStyle}`}
            >
              Back to top
              <ArrowUp className="size-4" aria-hidden="true" />
            </a>
          </article>
        </div>
      </main>

      <footer className="border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-7 text-sm sm:px-8">
          <p className="text-muted-foreground">Samiati · Preserving language. Respecting people.</p>
          <a
            href="mailto:hasb8882@gmail.com"
            className={`inline-flex items-center gap-1 rounded-sm font-medium text-primary-ink ${focusStyle}`}
          >
            Contact Samiati <ArrowUpRight className="size-4" aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
}
