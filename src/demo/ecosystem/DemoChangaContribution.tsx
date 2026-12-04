'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChangaAudioPlayer, ChangaRecorder } from '@/components/changa/ChangaRecorder';
import { useChangaRecordingDraft } from '@/hooks/useChangaRecordingDraft';
import {
  CHANGA_FORMAT_LABELS,
  isChangaRecordingMode,
  type ChangaContributionFormat,
} from '../../../convex/changa/recordingFormats';
import { demoId, type DemoContribution } from './store';

const DEMO_LANGUAGES = ['Kiswahili', 'English', 'Kikuyu', 'Dholuo'];
const PHRASES: Record<string, string> = {
  Kiswahili: 'Karibu nyumbani.',
  English: 'Welcome home.',
  Kikuyu: 'Wĩ mwega?',
  Dholuo: 'Idhi nade?',
};

export function DemoRecordingPlayback({ entry }: { entry: DemoContribution }) {
  const { recording, status } = useChangaRecordingDraft('demo-changa', entry.id);
  return recording ? (
    <ChangaAudioPlayer clip={recording.clip} label="Listen to sample recording" />
  ) : (
    <p role="status" className="text-sm">
      {status === 'loading'
        ? 'Loading sample recording…'
        : 'This recording is unavailable on this device.'}
    </p>
  );
}

export function DemoChangaContribution({
  entry,
  profileName,
  onSave,
}: {
  entry?: DemoContribution;
  profileName?: string;
  onSave: (entry: DemoContribution) => void;
}) {
  const [id] = useState(() => entry?.id ?? demoId('entry'));
  const [format, setFormat] = useState<ChangaContributionFormat>(entry?.recordingMode ?? 'text');
  const [language, setLanguage] = useState(entry?.language ?? 'Kiswahili');
  const [answer, setAnswer] = useState(entry?.text ?? '');
  const [phase, setPhase] = useState(entry?.status ?? 'Draft');
  const [keep, setKeep] = useState(false);
  const [recordingActive, setRecordingActive] = useState(false);
  const [saved, setSaved] = useState(Boolean(entry));
  const audio = useChangaRecordingDraft('demo-changa', id);
  const read = format === 'read_phrase';
  const editable = phase === 'Draft' || phase === 'Needs Revision';
  const ready = (read || !!answer.trim()) && (format === 'text' || audio.status === 'saved');
  const prompt = read
    ? PHRASES[language]
    : format === 'pronunciation'
      ? 'What word do you use for “home”?'
      : 'Share a familiar greeting and when you would use it.';

  function save(submit: boolean) {
    if (recordingActive || (submit && (!keep || !ready))) return;
    const status = submit ? 'Under Review' : phase === 'Needs Revision' ? phase : 'Draft';
    onSave({
      ...entry,
      id,
      title: entry?.title ?? (read ? prompt : answer.trim().slice(0, 60) || 'Sample greeting'),
      text: read ? prompt : answer,
      type: format === 'text' ? (entry?.type ?? 'Vocabulary') : 'Recording',
      recordingMode: format === 'text' ? undefined : format,
      language,
      status,
      reviews: entry?.reviews ?? [],
      authorName: entry?.authorName ?? profileName,
    });
    setSaved(true);
    setPhase(status);
  }

  return (
    <Card className="gap-4 p-5">
      <div className="flex flex-wrap gap-3">
        <label className="grid flex-1 gap-2 text-sm font-medium">
          Contribution language
          <select
            value={language}
            disabled={!editable || recordingActive || Boolean(audio.recording)}
            className="min-h-11 rounded-xl border bg-background px-3"
            onChange={(event) => setLanguage(event.target.value)}
          >
            {[...new Set([language, ...DEMO_LANGUAGES])].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="grid flex-1 gap-2 text-sm font-medium">
          Contribution format
          <select
            value={format}
            disabled={!editable || recordingActive || Boolean(audio.recording)}
            className="min-h-11 rounded-xl border bg-background px-3"
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'text' || isChangaRecordingMode(value)) setFormat(value);
            }}
          >
            {Object.entries(CHANGA_FORMAT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {editable ? (
        <>
          <p className="rounded-xl bg-muted p-4 text-sm">{prompt}</p>
          {!read && (
            <label className="grid gap-2 text-sm font-medium">
              {format === 'pronunciation' ? 'Your local word' : 'Your answer'}
              <textarea
                className="min-h-24 rounded-xl border bg-background p-3"
                value={answer}
                maxLength={5000}
                onChange={(event) => setAnswer(event.target.value)}
              />
            </label>
          )}
          {format !== 'text' && (
            <>
              <ChangaRecorder
                clip={audio.recording?.clip}
                disabled={audio.status === 'loading' || audio.status === 'saving'}
                onCapture={(clip) => void audio.capture(clip)}
                onRecordingChange={setRecordingActive}
              />
              {audio.status === 'saved' && (
                <p role="status" className="text-sm">
                  Recording saved on this device.
                </p>
              )}
              {audio.status === 'memory' && (
                <p role="alert" className="text-sm">
                  This browser could not save the recording for later playback.
                </p>
              )}
              {audio.recording && !recordingActive && (
                <Button type="button" variant="ghost" onClick={() => void audio.clear()}>
                  Remove recording
                </Button>
              )}
            </>
          )}
          {phase === 'Needs Revision' &&
            (entry?.reviews ?? []).map((note, index) => (
              <p key={index} className="text-sm">
                {note}
              </p>
            ))}
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={keep}
              onChange={(event) => setKeep(event.target.checked)}
            />
            Keep this sample on this device for demo review
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!keep || !ready || recordingActive}
              onClick={() => save(true)}
            >
              Submit demo contribution
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={recordingActive || (!answer.trim() && audio.status !== 'saved')}
              onClick={() => save(false)}
            >
              Save draft
            </Button>
            {saved && (
              <Button asChild variant="ghost">
                <Link href="/dashboard/changa-activity">View my activity</Link>
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <p role="status" className="font-medium">
            {phase === 'Under Review' ? 'Awaiting review' : phase}
          </p>
          <p className="whitespace-pre-wrap text-sm">{answer}</p>
          {format !== 'text' && audio.recording && (
            <ChangaAudioPlayer
              clip={audio.recording.clip}
              label="Listen to your submitted recording"
            />
          )}
          {(entry?.reviews ?? []).map((note, index) => (
            <p key={index} className="text-sm">
              {note}
            </p>
          ))}
          <Button asChild variant="outline">
            <Link href="/dashboard/changa-activity">View my activity</Link>
          </Button>
        </>
      )}
      <p className="text-sm text-muted-foreground">Demo text and recordings stay on this device.</p>
    </Card>
  );
}
