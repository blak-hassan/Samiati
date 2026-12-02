const supportEmail = 'hasb8882@gmail.com';

function enquiryHref(subject: string) {
  return `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`;
}

export const BILLING_SUPPORT_HREF = enquiryHref('Samiati billing question');
export const PRODUCT_SUPPORT_HREF = enquiryHref('Samiati feedback');
export const PLANS_FROM_SETTINGS_HREF = '/pricing?from=settings';
