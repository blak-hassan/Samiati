// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHANGA_RECOVERY_TTL_MS,
  clearChangaDraftRecovery,
  getRecentChangaDraftRecoveryTaskIds,
  readChangaDraftRecovery,
  writeChangaDraftRecovery,
} from '../src/lib/changaDraftRecovery';

beforeEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

const draft = () => ({
  targetText: 'private text',
  baseTargetText: '',
  draftVersion: 0,
  updatedAt: Date.now(),
});

describe('private tab draft recovery', () => {
  it('keeps recovery in this tab, scoped to both account and task', () => {
    expect(writeChangaDraftRecovery('account-a', 'task-a', draft())).toBe(true);
    expect(readChangaDraftRecovery('account-a', 'task-a')?.targetText).toBe('private text');
    expect(readChangaDraftRecovery('account-b', 'task-a')).toBeNull();
    expect(readChangaDraftRecovery('account-a', 'task-b')).toBeNull();
    expect(window.localStorage.length).toBe(0);
    clearChangaDraftRecovery('account-b', 'task-a');
    expect(readChangaDraftRecovery('account-a', 'task-a')).not.toBeNull();
    clearChangaDraftRecovery('account-a', 'task-a');
    expect(window.sessionStorage.length).toBe(0);
  });

  it('expires recovery copies and ignores malformed or oversized storage', () => {
    writeChangaDraftRecovery('account-a', 'task-a', {
      ...draft(),
      updatedAt: Date.now() - CHANGA_RECOVERY_TTL_MS - 1,
    });
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
    expect(window.sessionStorage.length).toBe(0);
    writeChangaDraftRecovery('account-a', 'task-a', draft());
    const key = window.sessionStorage.key(0)!;
    window.sessionStorage.setItem(
      key,
      JSON.stringify({ ...draft(), accountId: 'account-b', taskId: 'task-a' })
    );
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
    expect(
      writeChangaDraftRecovery('account-a', 'task-a', { ...draft(), targetText: 'x'.repeat(50001) })
    ).toBe(false);
  });

  it('degrades gracefully when browser storage is blocked or full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(writeChangaDraftRecovery('account-a', 'task-a', draft())).toBe(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => clearChangaDraftRecovery('account-a', 'task-a')).not.toThrow();
  });

  it('discovers only this account unsaved task identifiers in newest-first order', () => {
    const now = Date.now();
    writeChangaDraftRecovery('account-a', 'older-task', { ...draft(), updatedAt: now - 1000 });
    writeChangaDraftRecovery('account-a', 'newest-task', { ...draft(), updatedAt: now });
    writeChangaDraftRecovery('account-b', 'private-other-account', { ...draft(), updatedAt: now });
    writeChangaDraftRecovery('account-a', 'already-saved', {
      ...draft(),
      baseTargetText: 'private text',
    });
    writeChangaDraftRecovery('account-a', 'expired-task', {
      ...draft(),
      updatedAt: now - CHANGA_RECOVERY_TTL_MS - 1,
    });
    expect(getRecentChangaDraftRecoveryTaskIds('account-a')).toEqual(['newest-task', 'older-task']);
    expect(JSON.stringify(getRecentChangaDraftRecoveryTaskIds('account-a'))).not.toContain(
      'private text'
    );
    expect(getRecentChangaDraftRecoveryTaskIds('')).toEqual([]);
  });
});
