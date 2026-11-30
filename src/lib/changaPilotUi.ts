export const CHANGA_ADMIN_PATH = '/dashboard/changa-admin';

// The connected workspace is opt-in for locally run pilot verification.
// Convex independently checks every account, role, language and write.
export const isLocalChangaPilotUi =
  process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_CHANGA_PILOT_UI === 'true';
