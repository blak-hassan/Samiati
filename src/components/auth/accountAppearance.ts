import type { ComponentProps } from 'react';
import type { SignIn } from '@clerk/nextjs';

export const accountAppearance = {
  elements: {
    rootBox: 'w-full',
    cardBox: 'w-full rounded-2xl border border-border/70 bg-card shadow-none',
    card: 'bg-card text-card-foreground shadow-none',
    headerTitle: 'font-editorial text-3xl font-normal tracking-tight text-card-foreground',
    headerSubtitle: 'text-muted-foreground',
    formFieldLabel: 'font-medium text-card-foreground',
    formFieldInput:
      'min-h-11 rounded-xl border-input bg-background text-foreground focus-visible:ring-2 focus-visible:ring-ring',
    formButtonPrimary: 'min-h-11 rounded-xl bg-primary font-semibold text-primary-foreground',
    footerActionLink: 'font-medium text-card-foreground underline underline-offset-4',
    socialButtonsBlockButton:
      'min-h-11 rounded-xl border border-border/70 bg-background hover:bg-muted',
    socialButtonsBlockButtonText: 'font-medium text-foreground',
    dividerLine: 'bg-border',
    dividerText: 'text-muted-foreground',
    footer: 'bg-card text-card-foreground',
    footerAction: 'bg-card',
  },
  variables: {
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorBackground: 'var(--card)',
    colorForeground: 'var(--card-foreground)',
    colorNeutral: 'var(--card-foreground)',
    colorMuted: 'var(--muted)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorInput: 'var(--background)',
    colorInputForeground: 'var(--foreground)',
    colorRing: 'var(--ring)',
    borderRadius: 'var(--radius)',
    fontFamily: 'inherit',
  },
} satisfies NonNullable<ComponentProps<typeof SignIn>['appearance']>;
