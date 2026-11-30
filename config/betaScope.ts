/** Reviewed text-beta scope. Re-enabling a surface requires a separate code review. */
export type BetaSurface = 'social' | 'discover' | 'calls' | 'billing' | 'changa';

export const DEFERRED_BETA_SURFACES: readonly BetaSurface[] = Object.freeze([
  'social',
  'calls',
  'billing',
  'changa',
]);

/**
 * Connected Changa screens are an explicit opt-in in any environment. This is
 * only route availability: Convex independently enforces the pilot cohort,
 * language, role and intake policy on every read and write.
 */
export const isChangaPilotUi =
  process.env.NEXT_PUBLIC_CHANGA_PILOT_UI === 'true' &&
  Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);

export function isBetaSurfaceDeferred(surface: BetaSurface): boolean {
  if (surface === 'changa' && (isLocalChangaPreview || isChangaPilotUi)) return false;
  return DEFERRED_BETA_SURFACES.includes(surface);
}

export const isLocalChangaPreview =
  process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_CHANGA_PREVIEW === 'true';
