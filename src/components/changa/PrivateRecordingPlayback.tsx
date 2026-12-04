'use client';

import { useEffect, useRef, useState } from 'react';
import { useAction } from 'convex/react';
import type { FunctionArgs } from 'convex/server';
import { api } from '../../../convex/_generated/api';
import { Button } from '../ui/button';
import { ChangaAudioPlayer } from './ChangaRecorder';

export function PrivateRecordingPlayback(
  args: FunctionArgs<typeof api.changa.validation.loadPrivateRecording>
) {
  const load = useAction(api.changa.validation.loadPrivateRecording);
  const [clip, setClip] = useState<Blob>();
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  async function listen() {
    setStatus('loading');
    try {
      const result = await load(args);
      if (!live.current) return;
      setClip(new Blob([result.bytes], { type: result.mimeType }));
      setStatus('idle');
    } catch {
      if (live.current) setStatus('error');
    }
  }

  return (
    <section className="mt-4 space-y-2 rounded-xl border p-4" aria-label="Submitted recording">
      <h2 className="text-sm font-semibold">Submitted recording</h2>
      {clip ? (
        <ChangaAudioPlayer clip={clip} label="Listen to submitted recording" />
      ) : (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={status === 'loading'}
          onClick={() => void listen()}
        >
          {status === 'loading'
            ? 'Loading recording…'
            : status === 'error'
              ? 'Retry recording playback'
              : 'Load recording'}
        </Button>
      )}
      {status === 'error' && (
        <p role="alert" className="text-sm">
          The recording could not be loaded.
        </p>
      )}
    </section>
  );
}
