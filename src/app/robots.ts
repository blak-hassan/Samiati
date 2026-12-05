import type { MetadataRoute } from 'next';
import { getPublicSiteOrigin, isPublicSiteIndexable } from '@/lib/publicSite';

export default function robots(): MetadataRoute.Robots {
  if (!isPublicSiteIndexable()) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard', '/auth', '/sign-in', '/sign-up', '/api', '/checkout', '/settings'],
    },
    sitemap: getPublicSiteOrigin() + '/sitemap.xml',
  };
}
