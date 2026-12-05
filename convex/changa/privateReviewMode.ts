export const FIRST_PUBLIC_TEXT_POLICY_VERSION = 'samiati-kiswahili-private-review-v1';

/** Deployment-wide restriction for the private-review text round. */
export function isPrivateReviewOnly(): boolean {
  return process.env.SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY === 'true';
}

export function isPilotConsentScope(scope: string): boolean {
  return (
    scope === 'collection_storage' ||
    (!isPrivateReviewOnly() && (scope === 'training' || scope === 'research'))
  );
}

export function assertPrivateReviewConsent(consent: {
  allowTraining?: boolean;
  allowResearch?: boolean;
  allowPublicAttribution?: boolean;
}): void {
  if (
    isPrivateReviewOnly() &&
    (consent.allowTraining || consent.allowResearch || consent.allowPublicAttribution)
  ) {
    throw new Error('This pilot accepts private review consent only.');
  }
}

export function assertPrivateReviewRecord(scopes: readonly string[], attribution: string): void {
  if (
    isPrivateReviewOnly() &&
    (attribution !== 'private' || scopes.length !== 1 || scopes[0] !== 'collection_storage')
  ) {
    throw new Error('This pilot accepts private review consent only.');
  }
}
