import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://samiati.ai';

  return {
    rules: {
      userAgent: '*',
      allow: [
        '/',
        '/privacy-policy',
        '/terms-of-service',
        '/languages',
        '/onboarding',
        '/pricing',
        '/waitlist',
      ],
      disallow: ['/dashboard/', '/auth/', '/api/', '/checkout/', '/settings/'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
