export const CHANGA_RECORDING_MODES = ['read_phrase', 'pronunciation'] as const;
export type ChangaRecordingMode = (typeof CHANGA_RECORDING_MODES)[number];
export type ChangaContributionFormat = 'text' | ChangaRecordingMode;

export const CHANGA_FORMAT_LABELS: Record<ChangaContributionFormat, string> = {
  text: 'Text',
  read_phrase: 'Audio',
  pronunciation: 'Text + audio',
};

export const CHANGA_MAX_RECORDING_BYTES = 768 * 1024;
export const CHANGA_MAX_RECORDING_SECONDS = 30;

export function isChangaRecordingMode(value: unknown): value is ChangaRecordingMode {
  return value === 'read_phrase' || value === 'pronunciation';
}
