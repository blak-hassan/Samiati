'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteRecordingDraft,
  readRecordingDraft,
  saveRecordingDraft,
  type ChangaRecordingDraft,
} from '../lib/changaRecordingDraft';

export function useChangaRecordingDraft(owner: string, item: string) {
  const [recording, setRecording] = useState<ChangaRecordingDraft | null>(null);
  const [status, setStatus] = useState<'loading' | 'saved' | 'saving' | 'memory' | 'empty'>(
    'loading'
  );
  const operation = useRef({ sequence: 0 });

  useEffect(() => {
    const active = operation.current;
    const id = ++active.sequence;
    void readRecordingDraft(owner, item)
      .then((value) => {
        if (active.sequence !== id) return;
        setRecording(value);
        setStatus(value ? 'saved' : 'empty');
      })
      .catch(() => {
        if (active.sequence === id) setStatus('empty');
      });
    return () => {
      active.sequence++;
    };
  }, [owner, item]);

  const capture = useCallback(
    async (clip: Blob) => {
      const id = ++operation.current.sequence;
      const value = { clip, captureId: globalThis.crypto.randomUUID() };
      setRecording(value);
      setStatus('saving');
      try {
        await saveRecordingDraft(owner, item, value);
        if (operation.current.sequence === id) setStatus('saved');
      } catch {
        if (operation.current.sequence === id) setStatus('memory');
      }
    },
    [item, owner]
  );

  const clear = useCallback(async () => {
    const id = ++operation.current.sequence;
    await deleteRecordingDraft(owner, item).catch(() => undefined);
    if (operation.current.sequence === id) {
      setRecording(null);
      setStatus('empty');
    }
  }, [item, owner]);

  return { recording, status, capture, clear };
}
