'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';
import { startChangaVoiceCheck } from '@/lib/changaVoiceQuality';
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
  showCaptureState = false,
  checkQuality = false,
  onQualityChange,
}: {
  clip?: Blob;
  disabled?: boolean;
  onCapture: (clip: Blob) => void;
  onRecordingChange?: (active: boolean) => void;
  /** Extended feedback for Changa's main contribution screen and its preview only. */
  showCaptureState?: boolean;
  checkQuality?: boolean;
  onQualityChange?: (hint: string | undefined) => void;
}) {
  const [state, setState] = useState<'idle' | 'asking' | 'recording' | 'finishing'>('idle');
  const [error, setError] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const beganAt = useRef(0);
  const session = useRef(0);

  useEffect(() => {
    if (!showCaptureState || state !== 'recording') return;
    const interval = setInterval(() => {
      setElapsedSeconds(
        Math.min(
          CHANGA_MAX_RECORDING_SECONDS,
          Math.floor((performance.now() - beganAt.current) / 1000)
        )
      );
    }, 200);
    return () => clearInterval(interval);
  }, [showCaptureState, state]);

  function cancelPermission() {
    session.current++;
    setState('idle');
    setError('');
    activeCallback.current?.(false);
  }
  const active = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    timer: ReturnType<typeof setTimeout>;
    meter?: ReturnType<typeof startChangaVoiceCheck>;
    stopAt?: number;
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
        active.current.meter?.close();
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
        showCaptureState
          ? 'Microphone access is not available here. Open Changa directly in Chrome or Safari and tap Record.'
          : 'This browser cannot access a microphone here. Open Changa in a browser that supports recording.'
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
      const formats = showCaptureState ? [...MIME_TYPES, 'audio/webm', 'audio/ogg'] : MIME_TYPES;
      const mime = formats.find((candidate) => MediaRecorder.isTypeSupported(candidate));
      if (!mime) throw new Error('Recording format unsupported');
      const recorder = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 64_000 });
      const chunks: Blob[] = [];
      let meter: ReturnType<typeof startChangaVoiceCheck> | undefined;
      recorder.ondataavailable = ({ data }) => {
        if (data.size > 0) chunks.push(data);
      };
      recorder.onerror = () => {
        if (id !== session.current) return;
        session.current++;
        clearTimeout(active.current?.timer);
        active.current = null;
        stream?.getTracks().forEach((track) => track.stop());
        meter?.close();
        setError('Recording was interrupted. Try again.');
        setState('idle');
        activeCallback.current?.(false);
      };
      recorder.onstop = () => {
        stream?.getTracks().forEach((track) => track.stop());
        if (id !== session.current) return;
        clearTimeout(active.current?.timer);
        const duration = (active.current?.stopAt ?? performance.now()) - beganAt.current;
        active.current = null;
        const hint = meter?.finish(duration);
        const take = new Blob(chunks, { type: recorder.mimeType || mime });
        if (take.size >= 32 && take.size <= CHANGA_MAX_RECORDING_BYTES) {
          onQualityChange?.(hint);
          onCapture(take);
        } else {
          setError('No usable recording was captured. Try recording the full prompt again.');
        }
        setState('idle');
        activeCallback.current?.(false);
      };
      recorder.start();
      beganAt.current = performance.now();
      meter = checkQuality ? startChangaVoiceCheck(stream) : undefined;
      setElapsedSeconds(0);
      active.current = {
        recorder,
        stream,
        timer: setTimeout(() => stop(), CHANGA_MAX_RECORDING_SECONDS * 1000),
        meter,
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
          ? showCaptureState
            ? 'Microphone access was denied or blocked. Open Changa directly in Chrome or Safari, allow the mic for this site, then try again.'
            : 'Microphone access was denied. Allow access in your browser settings and try again.'
          : showCaptureState &&
              problem instanceof Error &&
              problem.message === 'Recording format unsupported'
            ? 'This browser cannot save a compatible recording. Try opening Changa directly in Chrome or Safari.'
            : 'The microphone could not start. Check your device and try again.'
      );
      setState('idle');
      activeCallback.current?.(false);
    }
  }

  function stop() {
    if (active.current?.recorder.state !== 'recording') return;
    active.current.stopAt = performance.now();
    setState('finishing');
    active.current.recorder.stop();
  }

  const isRecording = state === 'recording';
  const isReady = state === 'idle' && !!clip && !error;
  const displayTime = '0:' + String(elapsedSeconds).padStart(2, '0');

  return (
    <section
      aria-label="Voice recording"
      data-changa-recording={
        showCaptureState && (state === 'recording' || state === 'asking' || state === 'finishing')
          ? 'true'
          : undefined
      }
      className="space-y-3 rounded-xl border p-4"
    >
      {showCaptureState && (
        <div
          className={
            isRecording
              ? 'flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-red-500/60 bg-red-950 px-3 py-3 text-red-50'
              : 'flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-border bg-background/70 px-3 py-3'
          }
        >
          <span role="status" className="flex items-center gap-2 text-sm font-semibold">
            {isRecording && (
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-full bg-red-400 motion-safe:animate-pulse"
              />
            )}
            {isRecording
              ? 'Recording now'
              : state === 'asking'
                ? 'Waiting for microphone permission'
                : state === 'finishing'
                  ? 'Preparing playback'
                  : isReady
                    ? 'Recording ready to play'
                    : 'Not recording'}
          </span>
          {isRecording && (
            <span
              role="timer"
              aria-live="off"
              aria-label="Elapsed recording time"
              className="whitespace-nowrap text-sm font-semibold tabular-nums"
            >
              {displayTime} / 0:{CHANGA_MAX_RECORDING_SECONDS}
            </span>
          )}
        </div>
      )}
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
          {clip ? (showCaptureState ? 'Retake' : 'Record again') : 'Record'}
        </Button>
      )}
      {showCaptureState && state === 'asking' && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Tap Allow if your browser asks for microphone access. Nothing has been recorded yet.
          </p>
          <Button type="button" variant="ghost" onClick={cancelPermission}>
            Cancel
          </Button>
        </div>
      )}
      {!showCaptureState && state !== 'idle' && (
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
