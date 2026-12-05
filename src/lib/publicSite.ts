const DEFAULT_PUBLIC_ORIGIN = 'https://samiati.com';

export function getPublicSiteOrigin() {
  for (const value of [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.origin;
    } catch {
      // Try the next origin or the canonical fallback.
    }
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

export function isPublicSiteIndexable() {
  return process.env.NEXT_PUBLIC_APP_MODE === 'live' && process.env.VERCEL_ENV !== 'preview';
}
