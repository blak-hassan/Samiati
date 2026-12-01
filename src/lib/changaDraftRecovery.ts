/** A private, account/task-scoped recovery copy for this browser tab only. */
export type ChangaDraftRetry = { signature: string; key: string };
export type ChangaDraftRecovery = {
  targetText: string;
  baseTargetText: string;
  draftVersion: number;
  updatedAt: number;
  saveRetry?: ChangaDraftRetry;
  submitRetry?: ChangaDraftRetry;
};

const PREFIX = 'changa_private_task_recovery_v1:';
export const CHANGA_RECOVERY_TTL_MS = 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function storageKey(accountId: string, taskId: string): string {
  return `${PREFIX}${encodeURIComponent(accountId)}:${encodeURIComponent(taskId)}`;
}

function validRetry(value: unknown): value is ChangaDraftRetry | undefined {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object') return false;
  const retry = value as ChangaDraftRetry;
  return (
    typeof retry.signature === 'string' &&
    retry.signature.length <= 200000 &&
    typeof retry.key === 'string' &&
    retry.key.length > 0 &&
    retry.key.length <= 200
  );
}

export function readChangaDraftRecovery(
  accountId: string,
  taskId: string
): ChangaDraftRecovery | null {
  const store = storage();
  if (!store || !accountId || !taskId) return null;
  const key = storageKey(accountId, taskId);
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as ChangaDraftRecovery & {
      accountId: string;
      taskId: string;
    };
    if (
      !value ||
      value.accountId !== accountId ||
      value.taskId !== taskId ||
      typeof value.targetText !== 'string' ||
      value.targetText.length > 50000 ||
      typeof value.baseTargetText !== 'string' ||
      value.baseTargetText.length > 5000 ||
      !Number.isSafeInteger(value.draftVersion) ||
      value.draftVersion < 0 ||
      !Number.isFinite(value.updatedAt) ||
      value.updatedAt > Date.now() ||
      Date.now() - value.updatedAt > CHANGA_RECOVERY_TTL_MS ||
      !validRetry(value.saveRetry) ||
      !validRetry(value.submitRetry)
    ) {
      store.removeItem(key);
      return null;
    }
    return value;
  } catch {
    // A blocked/full store must never prevent editing or server draft saving.
    return null;
  }
}

export function writeChangaDraftRecovery(
  accountId: string,
  taskId: string,
  recovery: ChangaDraftRecovery
): boolean {
  const store = storage();
  if (!store || !accountId || !taskId || recovery.targetText.length > 50000) return false;
  try {
    store.setItem(
      storageKey(accountId, taskId),
      JSON.stringify({ ...recovery, accountId, taskId })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearChangaDraftRecovery(accountId: string, taskId: string): void {
  try {
    storage()?.removeItem(storageKey(accountId, taskId));
  } catch {
    // Browser storage may be disabled while an editor is open.
  }
}

/**
 * Return identifiers only, newest first. Callers must fetch each task through
 * the authorized server query and match the current language/campaign before
 * opening it. A recovery copy never establishes access or task eligibility.
 */
export function getRecentChangaDraftRecoveryTaskIds(accountId: string): string[] {
  const store = storage();
  if (!store || !accountId) return [];
  const prefix = `${PREFIX}${encodeURIComponent(accountId)}:`;
  const candidates: Array<{ taskId: string; updatedAt: number }> = [];
  try {
    // Snapshot keys first: expired entries may be removed while reading.
    const keys = Array.from({ length: Math.min(store.length, 200) }, (_, index) =>
      store.key(index)
    );
    for (const key of keys) {
      if (!key?.startsWith(prefix)) continue;
      let taskId: string;
      try {
        taskId = decodeURIComponent(key.slice(prefix.length));
      } catch {
        continue;
      }
      const recovery = readChangaDraftRecovery(accountId, taskId);
      if (
        recovery &&
        (recovery.targetText !== recovery.baseTargetText ||
          recovery.saveRetry ||
          recovery.submitRetry)
      )
        candidates.push({ taskId, updatedAt: recovery.updatedAt });
    }
  } catch {
    return [];
  }
  return candidates
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, 20)
    .map(({ taskId }) => taskId);
}
