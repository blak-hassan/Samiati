const supportEmail = 'hasb8882@gmail.com';

function enquiryHref(subject: string) {
  return `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`;
}

export const BILLING_SUPPORT_HREF = enquiryHref('Samiati billing question');
export const PRODUCT_SUPPORT_HREF = enquiryHref('Samiati feedback');
export const PLANS_FROM_SETTINGS_HREF = '/pricing?from=settings';

/** Canonical Free beta (Explore) benefits shared across /pricing and /settings/billing. */
export const FREE_BETA_PLAN_BENEFITS = [
  'Live text chat for invited accounts',
  'Explore experimental and planned languages',
  'Browse stories in Rada',
  'Explore cultural archives in Maktaba',
  'Suggest features & track updates on the Feedback portal',
] as const;

export type ProposedPlanOption = '500' | '2000' | 'business';

export const PROPOSED_PLAN_OPTIONS: ReadonlyArray<{
  id: ProposedPlanOption;
  label: string;
  price: string;
  summary: string;
}> = [
  {
    id: '500',
    label: 'Ksh 500',
    price: 'Ksh 500',
    summary:
      'We’re exploring two monthly price options. Features, usage limits, and differences between plans are still being defined.',
  },
  {
    id: '2000',
    label: 'Ksh 2,000',
    price: 'Ksh 2,000',
    summary:
      'We’re exploring two monthly price options. Features, usage limits, and differences between plans are still being defined.',
  },
  {
    id: 'business',
    label: 'Business',
    price: '',
    summary: 'Team plans are still being prepared. Tell us what your team needs.',
  },
];

export function resolveSettingsBackTarget(
  from?: string | string[] | null,
  fallback: { href: string; label: string } = { href: '/dashboard', label: 'Back to chat' }
): { href: string; label: string } {
  const value = Array.isArray(from) ? from[0] : from;
  switch (value) {
    case 'settings':
      return { href: '/dashboard/settings', label: 'Back to settings' };
    case 'all':
      return { href: '/dashboard/settings/all', label: 'Back to all settings' };
    case 'account':
      return { href: '/dashboard/settings/account', label: 'Back to account' };
    case 'billing':
      return { href: '/settings/billing', label: 'Back to billing' };
    default:
      return fallback;
  }
}
