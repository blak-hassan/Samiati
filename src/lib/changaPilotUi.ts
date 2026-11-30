import { isChangaPilotUi } from '../../config/betaScope';

export const CHANGA_ADMIN_PATH = '/dashboard/changa-admin';

/**
 * Connected pilot workspace opt-in. It is intentionally environment-independent:
 * production also requires the exact `true` value, and the Convex pilot policy
 * remains the authoritative admission boundary for every operation.
 */
export const isLocalChangaPilotUi = isChangaPilotUi;
