import { describe, expect, it, vi } from 'vitest';
import { ConversationSaveCoordinator } from '../src/lib/conversationWorkspace';
import type { Message } from '../src/types';

const message = (id: string): Message => ({
  id,
  sender: 'user',
  text: id,
  timestamp: new Date(1000),
});
function pending() {
  let resolve!: (id: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

describe('dashboard coordinator integration review', () => {
  it('finishes queued snapshots for the same account after navigating away, without stale navigation callbacks', async () => {
    const first = pending();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue('saved-thread');
    const saved = vi.fn();
    const coordinator = new ConversationSaveCoordinator(
      'clerk-a',
      {
        createId: () => 'request',
        persist,
        onFeedback: vi.fn(),
        onSaved: saved,
      },
      'saved-thread'
    );
    coordinator.save([message('one')]);
    coordinator.save([message('one'), message('two')]);
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    coordinator.activateConversation('other-thread');
    first.resolve('saved-thread');
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    expect(persist.mock.calls[1][0].messages.map((m: Message) => m.id)).toEqual(['one', 'two']);
    expect(saved).not.toHaveBeenCalled();
    coordinator.dispose();
  });

  it('does not let an old lifecycle completion decrement the resumed lifecycle pending count', async () => {
    const old = pending();
    const next = pending();
    const latest = pending();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => old.promise)
      .mockImplementationOnce(() => next.promise)
      .mockImplementationOnce(() => latest.promise);
    const saved = vi.fn();
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: () => 'request',
      persist,
      onFeedback: vi.fn(),
      onSaved: saved,
    });
    coordinator.save([message('one')]);
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    coordinator.suspend();
    coordinator.resume();
    coordinator.save([message('one'), message('two')]);
    coordinator.save([message('one'), message('two'), message('three')]);
    old.resolve('saved-thread');
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    next.resolve('saved-thread');
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(3));
    expect(saved).not.toHaveBeenCalled();
    latest.resolve('saved-thread');
    await vi.waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    coordinator.dispose();
  });

  it('keeps saving feedback while a newer full snapshot can recover an earlier failure', async () => {
    const first = pending();
    const second = pending();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const feedback = vi.fn();
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: () => 'request',
      persist,
      onFeedback: feedback,
      onSaved: vi.fn(),
    });
    coordinator.save([message('one')]);
    coordinator.save([message('one'), message('two')]);
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    first.reject(new Error('Transient failure'));
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    expect(feedback).toHaveBeenLastCalledWith({ status: 'saving' });
    second.resolve('saved-thread');
    coordinator.dispose();
  });

  it('only retries the newest failed snapshot and ignores retries while writes are pending', async () => {
    const first = pending();
    const second = pending();
    const retry = pending();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise)
      .mockImplementationOnce(() => retry.promise);
    const feedback = vi.fn();
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: () => 'request',
      persist,
      onFeedback: feedback,
      onSaved: vi.fn(),
    });
    coordinator.save([message('one')], { name: 'Old language', code: 'old' });
    coordinator.save([message('one'), message('two')], { name: 'Latest language', code: 'new' });
    first.reject(new Error('Old write failed'));
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    expect(feedback).toHaveBeenLastCalledWith({ status: 'saving' });
    coordinator.retry();
    expect(persist).toHaveBeenCalledTimes(2);
    second.reject(new Error('Latest write failed'));
    await vi.waitFor(() =>
      expect(feedback).toHaveBeenLastCalledWith({
        status: 'error',
        message: 'Latest write failed',
        retryAvailable: true,
      })
    );
    coordinator.retry();
    coordinator.retry();
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(3));
    expect(persist.mock.calls[2][0]).toMatchObject({
      language: 'Latest language',
      languageCode: 'new',
      messages: [{ id: 'one' }, { id: 'two' }],
    });
    retry.resolve('saved-thread');
    coordinator.dispose();
  });

  it('does not publish a retry failure while a newer snapshot is queued behind it', async () => {
    const initial = pending();
    const retry = pending();
    const newest = pending();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => initial.promise)
      .mockImplementationOnce(() => retry.promise)
      .mockImplementationOnce(() => newest.promise);
    const feedback = vi.fn();
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: () => 'request',
      persist,
      onFeedback: feedback,
      onSaved: vi.fn(),
    });
    coordinator.save([message('one')]);
    initial.reject(new Error('Initial failure'));
    await vi.waitFor(() =>
      expect(feedback).toHaveBeenLastCalledWith({
        status: 'error',
        message: 'Initial failure',
        retryAvailable: true,
      })
    );
    coordinator.retry();
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    coordinator.save([message('one'), message('latest')]);
    retry.reject(new Error('Retry failure'));
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(3));
    expect(feedback).toHaveBeenLastCalledWith({ status: 'saving' });
    newest.resolve('saved-thread');
    await vi.waitFor(() => expect(feedback).toHaveBeenLastCalledWith({ status: 'saved' }));
    coordinator.dispose();
  });
});
