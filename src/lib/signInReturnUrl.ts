import { validateChatHandoffReturnUrl } from './chatHandoff';
import { validateMaktabaReturnUrl } from './maktabaLocation';
import {
  FEEDBACK_CHANGELOG_PATH,
  FEEDBACK_PATH,
  FEEDBACK_PORTAL_PATH,
  FEEDBACK_ROADMAP_PATH,
  feedbackHref,
  feedbackPortalHref,
} from './productFeedback';

export const ACCOUNT_SETTINGS_RETURN_URL = '/dashboard/settings/account';

export const RADA_SAVED_RETURN_URL = '/dashboard/rada?view=saved';
export const RADA_FOLLOWING_RETURN_URL = '/dashboard/rada?view=following';

export function validateRadaSignInReturnUrl(value: string | null): string | null {
  return value === RADA_SAVED_RETURN_URL || value === RADA_FOLLOWING_RETURN_URL ? value : null;
}

const SAFE_POST_ID = /^[a-zA-Z0-9_-]{1,128}$/;

/** Only known app destinations and the existing chat handoff can be return URLs. */
export function validateSignInReturnUrl(value: string | null): string {
  const rada = validateRadaSignInReturnUrl(value);
  if (rada) return rada;
  const library = validateMaktabaReturnUrl(value);
  if (library) return library;
  if (value === ACCOUNT_SETTINGS_RETURN_URL) return value;
  if (
    value === FEEDBACK_PATH ||
    value === FEEDBACK_PORTAL_PATH ||
    value === FEEDBACK_ROADMAP_PATH ||
    value === FEEDBACK_CHANGELOG_PATH
  ) {
    return value;
  }
  const settingsPrefix = FEEDBACK_PATH + '?post=';
  if (value?.startsWith(settingsPrefix)) {
    const id = value.slice(settingsPrefix.length);
    if (SAFE_POST_ID.test(id)) return feedbackHref(id);
  }
  const portalPrefix = FEEDBACK_PORTAL_PATH + '/';
  if (value?.startsWith(portalPrefix)) {
    const id = value.slice(portalPrefix.length);
    if (SAFE_POST_ID.test(id)) return feedbackPortalHref(id);
  }
  return validateChatHandoffReturnUrl(value);
}
