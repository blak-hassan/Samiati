// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  forgetPermissions,
  readRememberedPermissions,
  rememberPermissions,
} from '../src/lib/changaConsentPreference';

const policy = { policyVersion: 'policy-1', requiredScopes: ['collection_storage'] as const };

beforeEach(() => {
  window.localStorage.clear();
});

describe('remembered Changa permission choices', () => {
  it('restores an opt-in choice for the same account, policy and scopes', () => {
    rememberPermissions('account-a', policy, {
      version: 'policy-1',
      collect: true,
      training: true,
      research: false,
    });

    expect(readRememberedPermissions('account-a', policy)).toEqual({
      version: 'policy-1',
      collect: true,
      training: true,
      research: false,
    });
  });

  it('ignores a stored choice for another account or a changed policy', () => {
    rememberPermissions('account-a', policy, {
      version: 'policy-1',
      collect: true,
      training: false,
      research: false,
    });

    expect(readRememberedPermissions('account-b', policy)).toBeNull();
    expect(
      readRememberedPermissions('account-a', { ...policy, policyVersion: 'policy-2' })
    ).toBeNull();
    expect(
      readRememberedPermissions('account-a', {
        ...policy,
        requiredScopes: ['collection_storage', 'training'] as const,
      })
    ).toBeNull();
  });

  it('never stores a choice that does not include collection consent', () => {
    rememberPermissions('account-a', policy, {
      version: 'policy-1',
      collect: false,
      training: true,
      research: true,
    });

    expect(readRememberedPermissions('account-a', policy)).toBeNull();
  });

  it('removes the stored choice on request', () => {
    rememberPermissions('account-a', policy, {
      version: 'policy-1',
      collect: true,
      training: false,
      research: false,
    });
    forgetPermissions('account-a');

    expect(readRememberedPermissions('account-a', policy)).toBeNull();
  });
});
