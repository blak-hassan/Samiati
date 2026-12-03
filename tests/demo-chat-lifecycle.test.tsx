// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDemoGeneration } from '../src/hooks/useDemoGeneration';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('starting a fresh local chat', () => {
  let root: Root;
  let container: HTMLDivElement;
  let chat: ReturnType<typeof useDemoGeneration>;
  function Harness() {
    chat = useDemoGeneration();
    return null;
  }
  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root.render(<Harness />));
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  it('clears a completed turn and accepts a new question without old content', async () => {
    let completed: ReturnType<typeof chat.send>;
    await act(async () => {
      completed = chat.send({ query: 'First question', languageCode: 'sw' });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
      await completed;
    });
    expect(chat.request?.assistantMessage?.text).toContain('First question');
    act(() => chat.reset());
    expect(chat.request).toBeNull();
    expect(chat.busy).toBe(false);
    await act(async () => {
      void chat.send({ query: 'Second question', languageCode: 'en' });
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(chat.request?.assistantMessage?.text).toContain('Second question');
    expect(chat.request?.assistantMessage?.text).not.toContain('First question');
  });

  it('keeps an unfinished reply attached to its question', async () => {
    await act(async () => {
      void chat.send({ query: 'Pending question', languageCode: 'sw' });
    });
    act(() => chat.reset());
    expect(chat.request?.userMessage.text).toBe('Pending question');
    expect(chat.busy).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(chat.request?.status).toBe('succeeded');
  });
});
