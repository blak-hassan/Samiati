const STORAGE_PREFIX = 'changa_language_preference_v1:';

/** A device preference only; the server still determines permitted languages. */
export function readChangaLanguage(accountId: string): string | null {
  if (typeof window === 'undefined' || !accountId) return null;
  try {
    const value = window.localStorage.getItem(`${STORAGE_PREFIX}${encodeURIComponent(accountId)}`);
    return value && /^[a-zA-Z0-9-]{1,35}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberChangaLanguage(accountId: string, language: string): void {
  if (typeof window === 'undefined' || !accountId || !/^[a-zA-Z0-9-]{1,35}$/.test(language)) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${encodeURIComponent(accountId)}`, language);
  } catch {
    // Choosing a language also works when device storage is unavailable.
  }
}
