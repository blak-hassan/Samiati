const STORAGE_PREFIX = 'changa_language_preference_v1:';
const LANGUAGES_PREFIX = 'changa_contribution_languages_v1:';

export function readChangaLanguages(accountId: string): string[] {
  if (typeof window === 'undefined' || !accountId) return [];
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(LANGUAGES_PREFIX + encodeURIComponent(accountId)) ?? '[]'
    );
    return Array.isArray(parsed)
      ? Array.from(
          new Set(
            parsed.filter(
              (entry): entry is string =>
                typeof entry === 'string' && /^[a-zA-Z0-9-]{1,35}$/.test(entry)
            )
          )
        ).slice(0, 20)
      : [];
  } catch {
    return [];
  }
}

export function rememberChangaLanguages(accountId: string, values: string[]): void {
  if (typeof window === 'undefined' || !accountId) return;
  try {
    window.localStorage.setItem(
      LANGUAGES_PREFIX + encodeURIComponent(accountId),
      JSON.stringify(
        Array.from(new Set(values.filter((value) => /^[a-zA-Z0-9-]{1,35}$/.test(value)))).slice(
          0,
          20
        )
      )
    );
  } catch {
    // The current session still works without device storage.
  }
}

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
