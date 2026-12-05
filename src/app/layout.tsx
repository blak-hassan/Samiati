import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro, Instrument_Serif, Lexend, Outfit } from 'next/font/google';
import localFont from 'next/font/local';
import './globals.css';
import { Analytics } from '@vercel/analytics/react';
import SettingsApplier from '@/components/settings/SettingsApplier';
import { isDemoMode } from '@/lib/appMode';
import { getPublicSiteOrigin, isPublicSiteIndexable } from '@/lib/publicSite';

const outfit = Outfit({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-samiati-outfit',
});
const bodyFont = Be_Vietnam_Pro({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-samiati-body',
});
const accentFont = Lexend({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  variable: '--font-samiati-accent',
});
const editorialFont = Instrument_Serif({
  weight: '400',
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  variable: '--font-samiati-editorial',
});
const materialSymbols = localFont({
  src: './fonts/material-symbols-outlined.woff2',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  variable: '--font-samiati-symbols',
});

const siteUrl = getPublicSiteOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  ...(isPublicSiteIndexable() ? {} : { robots: { index: false, follow: false } }),
  title: {
    template: '%s | Samiati',
    default: 'Samiati',
  },
  description:
    'Ask, explore, and create with AI in the language you call home. Samiati is an intelligent gateway to African knowledge, culture, journalism, and independent thinking.',
  icons: { icon: '/samiati-logo.svg' },
  openGraph: {
    title: 'Samiati — African knowledge, in your language',
    description:
      'Discover African stories, journalism, and culture. Understand them in your own language with Samiati.',
    url: siteUrl,
    siteName: 'Samiati',
    type: 'website',
    locale: 'en',
    images: [
      {
        url: `${siteUrl}/opengraph-image.png`,
        width: 1200,
        height: 630,
        alt: 'Samiati — Discover African stories, journalism, and culture',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Samiati — African knowledge, in your language',
    description:
      'Discover African stories, journalism, and culture. Understand them in your own language with Samiati.',
    images: [`${siteUrl}/opengraph-image.png`],
  },
};

// Resize the layout viewport when the on-screen keyboard opens so the
// bottom-pinned chat input stays visible above it on mobile.
export const viewport: Viewport = {
  interactiveWidget: 'resizes-content',
  viewportFit: 'cover',
};

import ClerkClientProvider from './ClerkClientProvider';
import ConvexClientProvider from './ConvexClientProvider';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${outfit.variable} ${bodyFont.variable} ${accentFont.variable} ${editorialFont.variable} ${materialSymbols.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased font-body bg-background text-foreground">
        <SettingsApplier />
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        {/*
          Clerk is mounted once, at the root, so every route — including the
          sign-in, sign-up and forgot-password pages that render Clerk
          components — has auth context available. Convex lives here too, so
          routes outside /dashboard (checkout, settings/billing, the waitlist)
          can query the backend. The dashboard's auth guard waits for Clerk
          to resolve while sharing this single Convex connection.
        */}
        <ClerkClientProvider>
          <ConvexClientProvider waitForAuth={false} withClerkProvider={false}>
            {children}
          </ConvexClientProvider>
        </ClerkClientProvider>
        {process.env.NODE_ENV === 'production' && !isDemoMode && <Analytics />}
      </body>
    </html>
  );
}
