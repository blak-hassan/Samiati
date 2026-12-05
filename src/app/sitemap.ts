import type { MetadataRoute } from 'next';
import { getPublicSiteOrigin, isPublicSiteIndexable } from '@/lib/publicSite';

// Only stable, public 200 pages. The homepage currently redirects to Chat;
// neither redirecting URLs nor account and activity pages belong here.
const publicPages = ['/languages', '/pricing', '/privacy-policy', '/terms-of-service'] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  if (!isPublicSiteIndexable()) return [];
  const origin = getPublicSiteOrigin();
  return publicPages.map((path) => ({ url: new URL(path, origin).href }));
}
