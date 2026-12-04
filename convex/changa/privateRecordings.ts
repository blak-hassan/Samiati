import { makeFunctionReference } from 'convex/server';
import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { ActionCtx, MutationCtx } from '../_generated/server';
import { requireCapability } from '../lib/capabilities';
import { CHANGA_MAX_RECORDING_BYTES } from './recordingFormats';

export const privateRecordingValidator = v.object({
  storageId: v.id('_storage'),
  mimeType: v.string(),
  sizeBytes: v.number(),
  sha256: v.string(),
});

export type PrivateRecording = typeof privateRecordingValidator.type;
type RecordingUpload = {
  submissionId: Id<'changaSubmissions'>;
  expectedClerkId?: string;
  consentPolicyVersion?: string;
  consent?: Doc<'changaSubmissions'>['consent'];
  correction?: boolean;
};

const authorize = makeFunctionReference<'mutation', RecordingUpload, null>(
  'changa/submissions:authorizeRecordingUpload'
);
const discardUnused = makeFunctionReference<'mutation', { storageId: Id<'_storage'> }, null>(
  'changa/submissions:discardUnusedRecording'
);

export function requirePrivateRecordingConsent(
  consent: Doc<'changaSubmissions'>['consent'] | undefined
): void {
  if (
    !consent?.isGranted ||
    consent.allowTraining ||
    consent.allowResearch ||
    consent.allowPublicAttribution
  )
    throw new Error('This recording requires consent for private collection and review');
}

function verifiedRecordingMime(type: string, bytes: ArrayBuffer): string {
  if (bytes.byteLength < 32 || bytes.byteLength > CHANGA_MAX_RECORDING_BYTES)
    throw new Error('Record a short clip under 768 KiB');
  const mime = type.split(';', 1)[0].trim().toLowerCase();
  const header = new Uint8Array(bytes, 0, 12);
  const tag = (start: number) => String.fromCharCode(...header.slice(start, start + 4));
  if (
    (mime === 'audio/webm' &&
      header[0] === 0x1a &&
      header[1] === 0x45 &&
      header[2] === 0xdf &&
      header[3] === 0xa3) ||
    (mime === 'audio/ogg' && tag(0) === 'OggS') ||
    (mime === 'audio/mp4' && tag(4) === 'ftyp')
  )
    return mime;
  throw new Error('This recording format could not be verified. Record a new clip.');
}

export async function withPrivateRecording<T>(
  ctx: ActionCtx,
  upload: RecordingUpload,
  media: { bytes: ArrayBuffer; mimeType: string },
  persist: (recording: PrivateRecording) => Promise<T>
): Promise<T> {
  requireCapability('changaAudio');
  requireCapability('changaIntake');
  const mimeType = verifiedRecordingMime(media.mimeType, media.bytes);
  await ctx.runMutation(authorize, upload);
  const digest = await crypto.subtle.digest('SHA-256', media.bytes);
  const sha256 = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const storageId = await ctx.storage.store(new Blob([media.bytes], { type: mimeType }));
  try {
    // The delayed check handles an interrupted action. Immediate cleanup is
    // idempotent and checks the committed link before removing any blob.
    await ctx.scheduler.runAfter(15 * 60_000, discardUnused, { storageId });
    return await persist({ storageId, mimeType, sizeBytes: media.bytes.byteLength, sha256 });
  } finally {
    await ctx.runMutation(discardUnused, { storageId }).catch(() => undefined);
  }
}

export async function attachPrivateRecording(
  ctx: MutationCtx,
  submissionId: Id<'changaSubmissions'>,
  recording: PrivateRecording
): Promise<void> {
  const [meta, current, used] = await Promise.all([
    ctx.db.system.get(recording.storageId),
    ctx.db
      .query('changaSubmissionAssets')
      .withIndex('by_submission', (q) => q.eq('submissionId', submissionId))
      .first(),
    ctx.db
      .query('changaSubmissionAssets')
      .withIndex('by_storage', (q) => q.eq('storageId', recording.storageId))
      .first(),
  ]);
  if (
    !meta ||
    meta.size !== recording.sizeBytes ||
    meta.sha256 !== recording.sha256 ||
    (meta.contentType !== undefined && meta.contentType !== recording.mimeType) ||
    current ||
    used
  )
    throw new Error('The recording could not be attached to this submission');
  await ctx.db.insert('changaSubmissionAssets', {
    submissionId,
    ...recording,
    assetType: 'audio',
    createdAt: Date.now(),
  });
}
