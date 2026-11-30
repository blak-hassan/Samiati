export type SecurityHeader = { key: string; value: string };

export function buildSecurityHeaders(
  environment: Record<string, string | undefined>
): SecurityHeader[];
