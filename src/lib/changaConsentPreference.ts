export type ChangaConsentScope = 'collection_storage' | 'training' | 'research';

export type ChangaConsentPolicyShape = {
  policyVersion: string;
  requiredScopes: ReadonlyArray<ChangaConsentScope>;
};

export type ChangaPermissionChoice = {
  version: string;
  collect: boolean;
  training: boolean;
  research: boolean;
};

type StoredPreference = ChangaPermissionChoice & {
  accountId: string;
  requiredScopes: string[];
  rememberedAt: number;
};

const STORAGE_KEY = 'changa_permission_preference_v1';

function scopeSignature(policy: ChangaConsentPolicyShape): string[] {
  return [...policy.requiredScopes].sort();
}

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Returns a previously remembered choice only when it belongs to this account
 * and still names the same policy version and the exact required scopes.
 * A changed policy therefore always forces a fresh, explicit choice.
 */
export function readRememberedPermissions(
  accountId: string,
  policy: ChangaConsentPolicyShape
): ChangaPermissionChoice | null {
  const store = storage();
  if (!store || !accountId) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Partial<StoredPreference> | null;
    if (!stored || stored.accountId !== accountId) return null;
    if (stored.version !== policy.policyVersion) return null;
    if (
      !Array.isArray(stored.requiredScopes) ||
      JSON.stringify(stored.requiredScopes) !== JSON.stringify(scopeSignature(policy))
    )
      return null;
    if (
      stored.collect !== true ||
      typeof stored.training !== 'boolean' ||
      typeof stored.research !== 'boolean'
    )
      return null;
    return {
      version: policy.policyVersion,
      collect: true,
      training: stored.training,
      research: stored.research,
    };
  } catch {
    return null;
  }
}

/** Persist a choice only after the server has accepted the contribution. */
export function rememberPermissions(
  accountId: string,
  policy: ChangaConsentPolicyShape,
  choice: ChangaPermissionChoice
): void {
  const store = storage();
  if (!store || !accountId || !choice.collect) return;
  const stored: StoredPreference = {
    accountId,
    version: policy.policyVersion,
    requiredScopes: scopeSignature(policy),
    collect: true,
    training: choice.training,
    research: choice.research,
    rememberedAt: Date.now(),
  };
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Storage full or unavailable — remembering a preference is best-effort.
  }
}

export function forgetPermissions(accountId: string): void {
  const store = storage();
  if (!store) return;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return;
    const stored = JSON.parse(raw) as Partial<StoredPreference> | null;
    if (!stored || stored.accountId === accountId) store.removeItem(STORAGE_KEY);
  } catch {
    try {
      store.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
