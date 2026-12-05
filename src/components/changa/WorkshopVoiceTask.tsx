'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChangaRecorder } from './ChangaRecorder';
import { Button } from '../ui/button';
import {
  deleteRecordingDraft,
  readRecordingDraft,
  saveRecordingDraft,
  type ChangaRecordingDraft,
} from '../../lib/changaRecordingDraft';

type Props = {
  language: string;
  prompt: string;
  draftKey: string;
  onRecordingChange: (active: boolean) => void;
  onNext: () => void;
  onPracticeComplete?: () => void;
};

const OWNER = 'changa-workshop-practice';

type DraftStatus = 'loading' | 'empty' | 'saving' | 'saved' | 'memory';
type Operation = 'idle' | 'sending' | 'discarding';

export default function WorkshopVoiceTask(props: Props) {
  return <VoiceTask key={props.draftKey} {...props} />;
}

function VoiceTask({
  language,
  prompt,
  draftKey,
  onRecordingChange,
  onNext,
  onPracticeComplete,
}: Props) {
  const [draft, setDraft] = useState<ChangaRecordingDraft | null>(null);
  const [status, setStatus] = useState<DraftStatus>('loading');
  const [operation, setOperation] = useState<Operation>('idle');
  const [recording, setRecording] = useState(false);
  const [quality, setQuality] = useState<string>();
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const [offline, setOffline] = useState(false);
  const active = useRef(false);
  const busyRef = useRef(false);
  const recordingCallback = useRef(onRecordingChange);
  const recordingActive = useRef(false);
  const mayHaveStoredClip = useRef(false);

  useEffect(() => {
    recordingCallback.current = onRecordingChange;
  }, [onRecordingChange]);

  useEffect(() => {
    let cancelled = false;
    active.current = true;
    const syncOffline = () => setOffline(!navigator.onLine);
    syncOffline();
    window.addEventListener('online', syncOffline);
    window.addEventListener('offline', syncOffline);
    void readRecordingDraft(OWNER, draftKey)
      .then((stored) => {
        if (cancelled) return;
        mayHaveStoredClip.current = Boolean(stored);
        setDraft(stored);
        setStatus(stored ? 'saved' : 'empty');
      })
      .catch(() => {
        if (cancelled) return;
        // If storage could not be read, an older draft might still be present.
        mayHaveStoredClip.current = true;
        setStatus('empty');
        setNotice('Saved drafts could not be loaded on this device.');
      });
    return () => {
      cancelled = true;
      active.current = false;
      if (recordingActive.current) {
        recordingActive.current = false;
        recordingCallback.current(false);
      }
      window.removeEventListener('online', syncOffline);
      window.removeEventListener('offline', syncOffline);
    };
  }, [draftKey]);

  const setCaptureActive = useCallback((isRecording: boolean) => {
    recordingActive.current = isRecording;
    setRecording(isRecording);
    recordingCallback.current(isRecording);
  }, []);

  const saveTake = async (value: ChangaRecordingDraft) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus('saving');
    setNotice('');
    try {
      await saveRecordingDraft(OWNER, draftKey, value);
      mayHaveStoredClip.current = true;
      if (active.current) setStatus('saved');
    } catch {
      if (active.current) {
        setStatus('memory');
        setNotice('This take is available on this page, but could not be saved for a refresh.');
      }
    } finally {
      busyRef.current = false;
    }
  };

  const onCapture = (clip: Blob) => {
    if (busyRef.current) return;
    const value = {
      clip,
      captureId: globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
    };
    setDraft(value);
    setFailed(false);
    void saveTake(value);
  };

  const finish = async (mode: Exclude<Operation, 'idle'>) => {
    if (!draft || busyRef.current || recordingActive.current) return;
    if (mode === 'sending') {
      if (!navigator.onLine || simulateFailure) {
        setSimulateFailure(false);
        setFailed(true);
        setNotice(
          !navigator.onLine
            ? 'You’re offline. Your take is still here. Reconnect and retry the practice send.'
            : 'Practice send failed as requested. Your take was kept. Tap Retry send to try again.'
        );
        return;
      }
    }
    busyRef.current = true;
    setOperation(mode);
    setNotice('');
    try {
      if (mayHaveStoredClip.current) await deleteRecordingDraft(OWNER, draftKey);
      mayHaveStoredClip.current = false;
      if (!active.current) return;
      setDraft(null);
      setStatus('empty');
      setQuality(undefined);
      setFailed(false);
      if (mode === 'sending') {
        setReceipt(true);
        onPracticeComplete?.();
      } else setNotice('Recording discarded from this device.');
    } catch {
      if (!active.current) return;
      setFailed(mode === 'sending');
      setNotice(
        mode === 'sending'
          ? 'The device draft could not be cleared, so the practice send did not finish. Retry when storage is available.'
          : 'The recording could not be removed. Try discarding again.'
      );
    } finally {
      busyRef.current = false;
      if (active.current) setOperation('idle');
    }
  };

  if (receipt) {
    return (
      <section
        className="space-y-3 rounded-xl border border-border p-4"
        aria-label="Practice receipt"
      >
        <h3 className="font-semibold" role="status">
          Practice recording complete
        </h3>
        <p className="text-sm text-muted-foreground">
          Nothing was uploaded or sent for review. This take was cleared from the practice drafts on
          this device.
        </p>
        <Button type="button" onClick={onNext} className="min-h-11">
          Next task
        </Button>
      </section>
    );
  }

  const locked = recording || status === 'loading' || status === 'saving' || operation !== 'idle';

  return (
    <section className="space-y-4" aria-label="Practice voice task">
      <div className="space-y-1 rounded-xl border border-border bg-muted/30 p-4">
        <p className="text-sm font-semibold">Read this aloud in {language}</p>
        <p className="text-lg leading-relaxed">{prompt}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        Practice only. You can listen before sending a practice receipt. Your audio stays on this
        device and is never sent for review.
      </p>
      <div className="space-y-3 rounded-xl border border-border p-3">
        <ChangaRecorder
          clip={draft?.clip}
          disabled={status === 'loading' || status === 'saving' || operation !== 'idle'}
          onCapture={onCapture}
          onRecordingChange={setCaptureActive}
          showCaptureState
          checkQuality
          onQualityChange={setQuality}
        />
        {quality && draft && !recording && (
          <p role="status" className="text-sm">
            {quality}
          </p>
        )}
        {status === 'loading' && (
          <p role="status" className="text-sm">
            Checking for a saved take…
          </p>
        )}
        {status === 'saving' && (
          <p role="status" className="text-sm">
            Saving on this device…
          </p>
        )}
        {status === 'saved' && draft && !recording && (
          <p className="text-sm text-muted-foreground">
            Draft saved on this device. Refresh to resume it here.
          </p>
        )}
        {offline && (
          <p className="text-sm text-muted-foreground">Offline. You can still record and listen.</p>
        )}
        {notice && (
          <p role={failed ? 'alert' : 'status'} className="text-sm">
            {notice}
          </p>
        )}
        {draft && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              className="min-h-11"
              disabled={locked}
              onClick={() => void finish('sending')}
            >
              {operation === 'sending'
                ? 'Finishing…'
                : failed
                  ? 'Retry send'
                  : 'Send practice recording'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={locked}
              onClick={() => void finish('discarding')}
            >
              Discard recording
            </Button>
            {status === 'memory' && (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={locked}
                onClick={() => void saveTake(draft)}
              >
                Retry saving draft
              </Button>
            )}
          </div>
        )}
        {draft && !recording && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={simulateFailure}
              disabled={locked}
              onChange={(event) => setSimulateFailure(event.target.checked)}
              className="size-4"
            />
            Simulate a failed send to practice retrying
          </label>
        )}
      </div>
    </section>
  );
}
