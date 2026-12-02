export type SecurityHeader = { key: string; value: string };
export const DISCOVER_IMAGE_SOURCES: readonly string[];

export function buildSecurityHeaders(
  environment: Record<string, string | undefined>
): SecurityHeader[];
