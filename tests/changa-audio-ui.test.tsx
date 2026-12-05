// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ChangaRecorder } from '../src/components/changa/ChangaRecorder';
import TaskContributionScreen from '../src/components/changa/TaskContributionScreen';

const editor = vi.hoisted(() => ({
  submit: vi.fn(),
  save: vi.fn(),
  send: vi.fn(),
  policy: { policyVersion: 'test-policy', requiredScopes: ['collection_storage'] },
}));

vi.mock('convex/react', () => ({
  useAction: () => editor.send,
  useMutation: () => vi.fn(),
  useQuery: () => editor.policy,
}));
vi.mock('../src/hooks/useChangaPilotTelemetry', () => ({ useChangaPilotTelemetry: () => vi.fn() }));
vi.mock('../src/hooks/useChangaDraft', () => ({
  useChangaDraft: () => ({
    ready: true,
    answer: '',
    saving: false,
    submitting: false,
    isCurrent: () => true,
    savedAt: 1,
    saveLatest: editor.save,
    submit: editor.submit,
  }),
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let host: HTMLDivElement;
let root: Root;
const stopTrack = vi.fn();
const requestMicrophone = vi.fn();

class Recorder {
  static isTypeSupported = (type: string) => type === 'audio/webm;codecs=opus';
  mimeType = 'audio/webm;codecs=opus';
  state = 'inactive';
  ondataavailable?: (event: { data: Blob }) => void;
  onstop?: () => void;
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob([new Uint8Array(80)]) });
    this.onstop?.();
  }
}

const button = (text: string) =>
  [...host.querySelectorAll('button')].find((node) => node.textContent === text)!;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  stopTrack.mockClear();
  editor.submit.mockReset();
  requestMicrophone.mockReset().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
  vi.stubGlobal('MediaRecorder', Recorder);
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi.fn(() => 'blob:changa-test');
      static revokeObjectURL = vi.fn();
    }
  );
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: requestMicrophone },
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Reflect.deleteProperty(navigator, 'mediaDevices');
  vi.unstubAllGlobals();
});

it('requests permission on demand, records, releases the microphone, and plays the captured clip', async () => {
  const capture = vi.fn();
  await act(async () => root.render(<ChangaRecorder onCapture={capture} />));
  expect(requestMicrophone).not.toHaveBeenCalled();
  await act(async () => button('Record').click());
  expect(requestMicrophone).toHaveBeenCalledWith({ audio: true });
  expect(host.textContent).toContain('Recording');
  await act(async () => button('Stop recording').click());
  expect(stopTrack).toHaveBeenCalledOnce();
  const clip = capture.mock.calls[0][0] as Blob;
  expect(clip.type).toBe('audio/webm;codecs=opus');
  expect(clip.size).toBe(80);
  await act(async () => root.render(<ChangaRecorder clip={clip} onCapture={capture} />));
  expect(host.querySelector('audio')?.getAttribute('src')).toBe('blob:changa-test');
  expect(button('Record again')).toBeDefined();
});

it('explains a denied permission and cleans up a pending microphone request after leaving', async () => {
  const capture = vi.fn();
  requestMicrophone.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
  await act(async () => root.render(<ChangaRecorder onCapture={capture} />));
  await act(async () => button('Record').click());
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    'Microphone access was denied'
  );
  let release!: (stream: { getTracks: () => Array<{ stop: typeof stopTrack }> }) => void;
  requestMicrophone.mockReturnValueOnce(
    new Promise((resolve) => {
      release = resolve;
    })
  );
  await act(async () => button('Record').click());
  await act(async () => root.render(null));
  await act(async () => release({ getTracks: () => [{ stop: stopTrack }] }));
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(capture).not.toHaveBeenCalled();
});

it('keeps a recorded take available when the contributor retries an upload', async () => {
  editor.submit
    .mockRejectedValueOnce(new Error('Connection dropped'))
    .mockResolvedValueOnce('submitted');
  await act(async () =>
    root.render(
      <TaskContributionScreen
        accountId="writer"
        task={{
          _id: 'phrase-task' as never,
          languageCode: 'sw',
          taskType: 'audio_reading',
          recordingMode: 'read_phrase',
          promptSourceText: 'Karibu nyumbani.',
        }}
        canWrite
        onNext={vi.fn()}
        onComplete={vi.fn()}
      />
    )
  );
  expect(host.querySelector('textarea#changa-answer')).toBeNull();
  expect(button('Submit contribution').disabled).toBe(true);
  await act(async () => button('Record').click());
  await act(async () => button('Stop recording').click());
  expect(button('Submit contribution').disabled).toBe(true);
  const consent = host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  await act(async () => consent.click());
  await act(async () => button('Submit contribution').click());
  expect(host.textContent).toContain('Connection dropped');
  expect(host.querySelector('audio')).not.toBeNull();
  const take = editor.submit.mock.calls[0][1];
  expect(take.recording.clip.size).toBe(80);
  await act(async () => button('Retry submission').click());
  expect(editor.submit).toHaveBeenNthCalledWith(
    2,
    { allowTraining: false, allowResearch: false },
    take
  );
});


it('shows real recording state, elapsed time, and the ready clip only in the opted-in contribution view', async () => {
  vi.useFakeTimers();
  const capture = vi.fn();
  const states = vi.fn();
  try {
    await act(async () => root.render(<ChangaRecorder showCaptureState onCapture={capture} onRecordingChange={states} />));
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Not recording');
    await act(async () => button('Record').click());
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Recording now');
    expect(host.querySelector('[role="timer"]')?.textContent).toContain('0:00');
    await act(async () => { vi.advanceTimersByTime(2200); });
    expect(host.querySelector('[role="timer"]')?.textContent).toContain('0:02');
    expect(capture).not.toHaveBeenCalled();
    await act(async () => button('Stop recording').click());
    const clip = capture.mock.calls[0][0] as Blob;
    await act(async () => root.render(<ChangaRecorder clip={clip} showCaptureState onCapture={capture} onRecordingChange={states} />));
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Recording ready to play');
    expect(host.querySelector('[role="timer"]')).toBeNull();
    expect(states.mock.calls).toEqual([[true], [false]]);
    expect(stopTrack).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it('never calls a pending microphone request a recording, and releases a late stream after cancellation', async () => {
  const capture = vi.fn();
  let grant!: (stream: { getTracks: () => Array<{ stop: typeof stopTrack }> }) => void;
  requestMicrophone.mockReturnValueOnce(new Promise((resolve) => { grant = resolve; }));
  await act(async () => root.render(<ChangaRecorder showCaptureState onCapture={capture} />));
  await act(async () => button('Record').click());
  expect(host.querySelector('[role="status"]')?.textContent).toBe('Waiting for microphone permission');
  expect(host.querySelector('[role="timer"]')).toBeNull();
  await act(async () => button('Cancel').click());
  await act(async () => grant({ getTracks: () => [{ stop: stopTrack }] }));
  expect(host.querySelector('[role="status"]')?.textContent).toBe('Not recording');
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(capture).not.toHaveBeenCalled();
});

it('does not change the legacy recorder used outside the contribution screen', async () => {
  await act(async () => root.render(<ChangaRecorder onCapture={vi.fn()} />));
  await act(async () => button('Record').click());
  expect(host.querySelector('[role="status"]')?.textContent).toBe('Recording');
  expect(host.querySelector('[role="timer"]')).toBeNull();
});
