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

const CUSTOM_PROMPT_VALUE = '__custom__';

const TEXT_PROMPT_SUGGESTIONS = [
  'A greeting used at home, and when you would say it',
  'A phrase used at the market to ask the price of something',
  'A warm way to welcome a visitor into your home',
  'A saying elders use to give advice or encouragement',
  'How you ask someone how their day has been',
  'A phrase used to wish someone a safe journey',
  'A common expression used during meals or celebrations',
  'A polite way to ask for help in your community',
];

const PRONUNCIATION_PROMPT_SUGGESTIONS = [
  'A word for “home” in your language',
  'How you say “thank you” warmly',
  'A word for “water” used in everyday life',
  'A local name for a common food',
  'A word elders use that young people should know',
  'How you greet someone in the morning',
];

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
  const [promptChoice, setPromptChoice] = useState<string>(TEXT_PROMPT_SUGGESTIONS[0]);
  const [customPrompt, setCustomPrompt] = useState('');
  const audio = useChangaRecordingDraft('demo-changa', id);
  const read = format === 'read_phrase';
  const editable = phase === 'Draft' || phase === 'Needs Revision';
  const promptSuggestions =
    format === 'pronunciation' ? PRONUNCIATION_PROMPT_SUGGESTIONS : TEXT_PROMPT_SUGGESTIONS;
  const activePromptChoice =
    promptChoice === CUSTOM_PROMPT_VALUE || promptSuggestions.includes(promptChoice)
      ? promptChoice
      : promptSuggestions[0];
  const prompt = read
    ? PHRASES[language]
    : activePromptChoice === CUSTOM_PROMPT_VALUE
      ? customPrompt.trim() || 'Describe what you want to contribute'
      : activePromptChoice;
  const ready =
    (read || !!answer.trim()) &&
    (format === 'text' || audio.status === 'saved') &&
    (!read && activePromptChoice === CUSTOM_PROMPT_VALUE ? Boolean(customPrompt.trim()) : true);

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
              if (value === 'text' || isChangaRecordingMode(value)) {
                setFormat(value);
                setPromptChoice(
                  value === 'pronunciation'
                    ? PRONUNCIATION_PROMPT_SUGGESTIONS[0]
                    : TEXT_PROMPT_SUGGESTIONS[0]
                );
                setCustomPrompt('');
              }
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
          {read ? (
            <p className="rounded-xl bg-muted p-4 text-sm">{prompt}</p>
          ) : (
            <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
              <label className="grid gap-2 text-sm font-medium">
                Samiati suggestion
                <select
                  value={activePromptChoice}
                  disabled={!editable || recordingActive}
                  className="min-h-11 rounded-xl border bg-background px-3 text-sm"
                  onChange={(event) => setPromptChoice(event.target.value)}
                >
                  {promptSuggestions.map((suggestion) => (
                    <option key={suggestion} value={suggestion}>
                      {suggestion}
                    </option>
                  ))}
                  <option value={CUSTOM_PROMPT_VALUE}>Write my own prompt…</option>
                </select>
              </label>
              <p className="text-xs text-muted-foreground">
                Suggestions highlight language data Samiati needs. Pick one, or write your own.
              </p>
              {activePromptChoice === CUSTOM_PROMPT_VALUE ? (
                <label className="grid gap-2 text-sm font-medium">
                  Your prompt
                  <textarea
                    className="min-h-20 rounded-xl border bg-background p-3 text-sm"
                    value={customPrompt}
                    maxLength={280}
                    placeholder="Describe what you want to contribute…"
                    onChange={(event) => setCustomPrompt(event.target.value)}
                  />
                </label>
              ) : (
                <p className="text-sm text-foreground">{prompt}</p>
              )}
            </div>
          )}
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
