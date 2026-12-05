// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import WorkshopVoiceTask from '../src/components/changa/WorkshopVoiceTask';

const device = vi.hoisted(() => ({
  records: new Map<string, unknown>(),
  read: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('../src/lib/changaRecordingDraft', () => ({
  readRecordingDraft: device.read,
  saveRecordingDraft: device.save,
  deleteRecordingDraft: device.remove,
}));

vi.mock('../src/components/changa/ChangaRecorder', () => ({
  ChangaRecorder: ({
    clip,
    disabled,
    onCapture,
  }: {
    clip?: Blob;
    disabled?: boolean;
    onCapture: (blob: Blob) => void;
  }) => (
    <button type="button" disabled={disabled} onClick={() => onCapture(new Blob(['test take']))}>
      {clip ? 'Retake' : 'Record'}
    </button>
  ),
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let host: HTMLDivElement;
let root: Root;
let online: ReturnType<typeof vi.spyOn>;
const onNext = vi.fn();
const onRecordingChange = vi.fn();
const draftKey = 'sw:clip-dev';
const readKey = (owner: string, item: string) => owner + ':' + item;

function button(label: string) {
  const element = [...host.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label
  );
  if (!element) throw new Error('Missing button: ' + label);
  return element;
}

async function click(label: string) {
  await act(async () => button(label).click());
}

async function render(key = draftKey) {
  await act(async () =>
    root.render(
      <WorkshopVoiceTask
        language="Kiswahili"
        prompt="Habari za leo?"
        draftKey={key}
        onNext={onNext}
        onRecordingChange={onRecordingChange}
      />
    )
  );
}

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  onNext.mockClear();
  device.records.clear();
  device.read
    .mockReset()
    .mockImplementation(async (owner, item) => device.records.get(readKey(owner, item)) ?? null);
  device.save.mockReset().mockImplementation(async (owner, item, draft) => {
    device.records.set(readKey(owner, item), draft);
  });
  device.remove.mockReset().mockImplementation(async (owner, item) => {
    device.records.delete(readKey(owner, item));
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it('shows the prompt before the microphone and recovers a device draft on reload', async () => {
  await render();
  expect(host.textContent!.indexOf('Habari za leo?')).toBeLessThan(
    host.textContent!.indexOf('Record')
  );
  await click('Record');
  expect(device.save).toHaveBeenCalledWith(
    'changa-workshop-practice',
    draftKey,
    expect.objectContaining({ clip: expect.any(Blob) })
  );
  expect(host.textContent).toContain('Draft saved on this device');
  await act(async () => root.unmount());
  root = createRoot(host);
  await render();
  expect(button('Retake')).toBeTruthy();
  await render('sw:a-different-task');
  expect(button('Record')).toBeTruthy();
  expect(host.textContent).not.toContain('Send practice recording');
});

it('keeps the draft after a simulated failure and clears it only after retry', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  await render();
  await click('Record');
  await act(async () => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  await click('Send practice recording');
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('Practice send failed');
  expect(device.records.size).toBe(1);
  expect(device.remove).not.toHaveBeenCalled();
  await click('Retry send');
  expect(host.textContent).toContain('Practice recording complete');
  expect(host.textContent).toContain('Nothing was uploaded or sent for review');
  expect(device.records.size).toBe(0);
  expect(fetchSpy).not.toHaveBeenCalled();
  await click('Next task');
  expect(onNext).toHaveBeenCalledOnce();
});

it('keeps an offline take until the learner reconnects or discards', async () => {
  online.mockReturnValue(false);
  await render();
  await click('Record');
  await click('Send practice recording');
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('You’re offline');
  expect(device.records.size).toBe(1);
  online.mockReturnValue(true);
  await act(async () => window.dispatchEvent(new Event('online')));
  await click('Discard recording');
  expect(device.records.size).toBe(0);
  expect(host.textContent).toContain('Recording discarded from this device');
  expect(host.textContent).not.toContain('Practice recording complete');
});

it('keeps the take and offers retry when deletion from device storage fails', async () => {
  await render();
  await click('Record');
  device.remove.mockRejectedValueOnce(new Error('storage not available'));
  await click('Send practice recording');
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('could not be cleared');
  expect(device.records.size).toBe(1);
  await click('Retry send');
  expect(host.textContent).toContain('Practice recording complete');
});
