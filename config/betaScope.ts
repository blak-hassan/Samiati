/** Reviewed text-beta scope. Re-enabling a surface requires a separate code review. */
export type BetaSurface = 'social' | 'discover' | 'calls' | 'billing' | 'changa';

export const DEFERRED_BETA_SURFACES: readonly BetaSurface[] = Object.freeze([
  'social',
  'calls',
  'billing',
  'changa',
]);

export function isBetaSurfaceDeferred(surface: BetaSurface): boolean {
  if (surface === 'changa' && isLocalChangaPreview) return false;
  return DEFERRED_BETA_SURFACES.includes(surface);
}

export const isLocalChangaPreview =
  process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_CHANGA_PREVIEW === 'true';
