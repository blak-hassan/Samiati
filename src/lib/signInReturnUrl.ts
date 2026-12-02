import { validateChatHandoffReturnUrl } from './chatHandoff';
import { FEEDBACK_PATH, feedbackHref } from './productFeedback';

/** Only the board, an individual request, and the existing chat handoff are return destinations. */
export function validateSignInReturnUrl(value: string | null): string {
  if (value === FEEDBACK_PATH) return FEEDBACK_PATH;
  const prefix = FEEDBACK_PATH + '?post=';
  if (value?.startsWith(prefix)) {
    const id = value.slice(prefix.length);
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return feedbackHref(id);
  }
  return validateChatHandoffReturnUrl(value);
}
