'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';
import {
  CHANGA_MAX_RECORDING_BYTES,
  CHANGA_MAX_RECORDING_SECONDS,
} from '../../../convex/changa/recordingFormats';

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export function ChangaAudioPlayer({ clip, label }: { clip: Blob; label: string }) {
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = player.current;
    if (!element) return;
    const source = URL.createObjectURL(clip);
    element.src = source;
    return () => {
      element.removeAttribute('src');
      URL.revokeObjectURL(source);
    };
  }, [clip]);
  return <audio ref={player} controls preload="metadata" className="w-full" aria-label={label} />;
}

export function ChangaRecorder({
  clip,
  disabled,
  onCapture,
  onRecordingChange,
}: {
  clip?: Blob;
  disabled?: boolean;
  onCapture: (clip: Blob) => void;
  onRecordingChange?: (active: boolean) => void;
}) {
  const [state, setState] = useState<'idle' | 'asking' | 'recording' | 'finishing'>('idle');
  const [error, setError] = useState('');
  const session = useRef(0);
  const active = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const activeCallback = useRef(onRecordingChange);
  useEffect(() => {
    activeCallback.current = onRecordingChange;
  }, [onRecordingChange]);

  useEffect(
    () => () => {
      session.current++;
      if (active.current) {
        clearTimeout(active.current.timer);
        if (active.current.recorder.state !== 'inactive') active.current.recorder.stop();
        active.current.stream.getTracks().forEach((track) => track.stop());
        active.current = null;
      }
    },
    []
  );

  async function start() {
    if (state !== 'idle' || disabled) return;
    setError('');
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError(
        'This browser cannot access a microphone here. Open Changa in a browser that supports recording.'
      );
      return;
    }
    const id = ++session.current;
    setState('asking');
    activeCallback.current?.(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== session.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mime = MIME_TYPES.find((candidate) => MediaRecorder.isTypeSupported(candidate));
      if (!mime) throw new Error('Recording format unsupported');
      const recorder = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 64_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => {
        if (data.size > 0) chunks.push(data);
      };
      recorder.onerror = () => {
        if (id !== session.current) return;
        session.current++;
        clearTimeout(active.current?.timer);
        active.current = null;
        stream?.getTracks().forEach((track) => track.stop());
        setError('Recording was interrupted. Try again.');
        setState('idle');
        activeCallback.current?.(false);
      };
      recorder.onstop = () => {
        stream?.getTracks().forEach((track) => track.stop());
        if (id !== session.current) return;
        clearTimeout(active.current?.timer);
        active.current = null;
        const take = new Blob(chunks, { type: recorder.mimeType || mime });
        if (take.size >= 32 && take.size <= CHANGA_MAX_RECORDING_BYTES) onCapture(take);
        else setError('No usable recording was captured. Try a shorter take.');
        setState('idle');
        activeCallback.current?.(false);
      };
      recorder.start();
      active.current = {
        recorder,
        stream,
        timer: setTimeout(() => stop(), CHANGA_MAX_RECORDING_SECONDS * 1000),
      };
      setState('recording');
    } catch (problem) {
      stream?.getTracks().forEach((track) => track.stop());
      if (id !== session.current) return;
      setError(
        problem &&
          typeof problem === 'object' &&
          'name' in problem &&
          problem.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow access in your browser settings and try again.'
          : 'The microphone could not start. Check your device and try again.'
      );
      setState('idle');
      activeCallback.current?.(false);
    }
  }

  function stop() {
    if (active.current?.recorder.state !== 'recording') return;
    setState('finishing');
    active.current.recorder.stop();
  }

  return (
    <section aria-label="Voice recording" className="space-y-3 rounded-xl border p-4">
      <p className="text-sm text-muted-foreground">
        Record up to {CHANGA_MAX_RECORDING_SECONDS} seconds. Listen before submitting.
      </p>
      {clip && state === 'idle' && (
        <ChangaAudioPlayer clip={clip} label="Listen to your recording" />
      )}
      {state === 'recording' ? (
        <Button type="button" onClick={stop} className="min-h-11">
          Stop recording
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={disabled || state !== 'idle'}
          onClick={() => void start()}
          className="min-h-11"
        >
          {clip ? 'Record again' : 'Record'}
        </Button>
      )}
      {state !== 'idle' && (
        <p role="status" className="text-sm">
          {state === 'asking'
            ? 'Waiting for microphone access'
            : state === 'recording'
              ? 'Recording'
              : 'Preparing playback'}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
