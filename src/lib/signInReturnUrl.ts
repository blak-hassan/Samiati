import { validateChatHandoffReturnUrl } from './chatHandoff';
import { FEEDBACK_PATH, feedbackHref } from './productFeedback';

/** Only known app destinations and the existing chat handoff can be return URLs. */
export function validateSignInReturnUrl(value: string | null): string {
  if (value === '/dashboard/maktaba') return value;
  if (value === FEEDBACK_PATH) return FEEDBACK_PATH;
  const prefix = FEEDBACK_PATH + '?post=';
  if (value?.startsWith(prefix)) {
    const id = value.slice(prefix.length);
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return feedbackHref(id);
  }
  return validateChatHandoffReturnUrl(value);
}
