import type { SaveConversationInput } from './conversationRecords';
import type { Message } from '@/types';
import type { Conversation } from '@/types';

export type SaveFeedback =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved' }
  | { status: 'error'; message: string; retryAvailable: boolean };

export function shouldLoadMoreConversationMessages(
  status: string,
  loadedCount: number,
  totalCount: number,
  lastRequestedCount: number | null
) {
  return (
    status === 'CanLoadMore' &&
    totalCount <= 500 &&
    loadedCount < totalCount &&
    lastRequestedCount !== loadedCount
  );
}

export type ConversationViewState = {
  selectionId: string | null;
  ready: boolean;
  conversation: Conversation | null;
  token: number;
};

export function createConversationView(selectionId: string | null): ConversationViewState {
  return { selectionId, ready: !selectionId, conversation: null, token: 0 };
}

export function selectConversationView(
  current: ConversationViewState,
  selectionId: string | null
): ConversationViewState {
  return {
    selectionId,
    ready: !selectionId,
    conversation: null,
    token: current.token + 1,
  };
}

export function hydrateConversationView(
  current: ConversationViewState,
  selectionId: string,
  conversation: Conversation
): ConversationViewState {
  if (current.selectionId !== selectionId || current.ready) return current;
  return { ...current, ready: true, conversation };
}

export function adoptSavedConversationView(
  current: ConversationViewState,
  conversationId: string
): ConversationViewState {
  return { ...current, selectionId: conversationId };
}

export function shouldMountConversationEditor(
  view: ConversationViewState,
  routeConversationId: string | null,
  ownSavedConversationId: string | null,
  accountReady: boolean
) {
  return (
    accountReady &&
    view.ready &&
    (view.selectionId === routeConversationId ||
      (Boolean(routeConversationId) &&
        ownSavedConversationId === routeConversationId &&
        view.selectionId === null))
  );
}

type Lane = {
  requestId: string;
  conversationId?: string;
  queue: Promise<void>;
  failed?: SaveConversationInput;
  pending: number;
};

type SaveCoordinatorOptions = {
  createId: () => string;
  persist: (input: SaveConversationInput) => Promise<string>;
  onFeedback: (feedback: SaveFeedback) => void;
  onSaved: (conversationId: string, epoch: number) => void;
};

/** Serializes snapshots per draft/thread and keeps request keys stable across retries. */
export class ConversationSaveCoordinator {
  private accountId: string;
  private activeKey: string;
  private lanes = new Map<string, Lane>();
  private epoch = 0;
  private suspended = false;
  private cancellationGeneration = 0;
  private options: SaveCoordinatorOptions;

  constructor(
    accountId: string,
    options: SaveCoordinatorOptions,
    initialConversationId?: string | null
  ) {
    this.accountId = accountId;
    this.options = options;
    this.activeKey = initialConversationId
      ? `conversation:${initialConversationId}`
      : this.newDraftKey();
    this.ensureLane(this.activeKey);
  }

  private newDraftKey() {
    return `draft:${this.options.createId()}`;
  }

  private ensureLane(key: string) {
    let lane = this.lanes.get(key);
    if (!lane) {
      lane = { requestId: this.options.createId(), queue: Promise.resolve(), pending: 0 };
      if (key.startsWith('conversation:')) lane.conversationId = key.slice('conversation:'.length);
      this.lanes.set(key, lane);
    }
    return lane;
  }

  private current(epoch: number, key: string) {
    return !this.suspended && epoch === this.epoch && key === this.activeKey;
  }

  private canContinue(generation: number) {
    return !this.suspended && generation === this.cancellationGeneration;
  }

  resume() {
    if (!this.suspended) return;
    this.suspended = false;
  }

  suspend() {
    if (this.suspended) return;
    this.suspended = true;
    this.cancellationGeneration += 1;
    this.epoch += 1;
    for (const lane of this.lanes.values()) lane.pending = 0;
  }

  setAccount(accountId: string) {
    if (accountId === this.accountId) return;
    this.accountId = accountId;
    this.cancellationGeneration += 1;
    this.epoch += 1;
    this.lanes.clear();
    this.activeKey = this.newDraftKey();
    this.ensureLane(this.activeKey);
    this.options.onFeedback({ status: 'idle' });
  }

  activateNewDraft() {
    this.epoch += 1;
    this.activeKey = this.newDraftKey();
    this.ensureLane(this.activeKey);
    this.options.onFeedback({ status: 'idle' });
  }

  activateConversation(conversationId: string | null) {
    this.epoch += 1;
    this.activeKey = conversationId ? `conversation:${conversationId}` : this.newDraftKey();
    this.ensureLane(this.activeKey);
    this.options.onFeedback({ status: 'idle' });
  }

  save(messages: Message[], language?: { name: string; code: string }) {
    if (this.suspended || messages.length === 0) return;
    const key = this.activeKey;
    const epoch = this.epoch;
    const lane = this.ensureLane(key);
    lane.failed = undefined;
    const firstUserMessage = messages.find((message) => message.sender === 'user')?.text.trim();
    const payload: SaveConversationInput = {
      clientRequestId: lane.requestId,
      ...(lane.conversationId ? { conversationId: lane.conversationId } : {}),
      messages: messages.map((message) => ({
        id: message.id,
        sender: message.sender,
        text: message.text,
        timestamp: message.timestamp,
        ...(message.targetLanguage === undefined ? {} : { targetLanguage: message.targetLanguage }),
      })),
      ...(firstUserMessage ? { title: firstUserMessage.slice(0, 80) } : {}),
      ...(language ? { language: language.name, languageCode: language.code } : {}),
    };
    lane.pending += 1;
    this.options.onFeedback({ status: 'saving' });
    const generation = this.cancellationGeneration;
    lane.queue = lane.queue.then(async () => {
      if (!this.canContinue(generation)) return;
      const effectivePayload = lane.conversationId
        ? { ...payload, conversationId: lane.conversationId }
        : payload;
      try {
        const conversationId = await this.options.persist(effectivePayload);
        if (!this.canContinue(generation)) return;
        lane.conversationId = conversationId;
        lane.failed = undefined;
        lane.pending = Math.max(0, lane.pending - 1);
        if (this.current(epoch, key)) {
          if (lane.pending > 0) this.options.onFeedback({ status: 'saving' });
          else {
            this.options.onFeedback({ status: 'saved' });
            this.options.onSaved(conversationId, epoch);
          }
        }
      } catch (error) {
        if (!this.canContinue(generation)) return;
        lane.pending = Math.max(0, lane.pending - 1);
        if (this.current(epoch, key)) {
          if (lane.pending > 0) this.options.onFeedback({ status: 'saving' });
          else {
            lane.failed = effectivePayload;
            this.options.onFeedback({
              status: 'error',
              message: error instanceof Error ? error.message : 'Conversation could not be saved.',
              retryAvailable: true,
            });
          }
        }
      }
    });
  }

  retry() {
    if (this.suspended) return;
    const key = this.activeKey;
    const epoch = this.epoch;
    const lane = this.ensureLane(key);
    if (!lane.failed || lane.pending > 0) return;
    const payload = lane.failed;
    const generation = this.cancellationGeneration;
    lane.pending += 1;
    this.options.onFeedback({ status: 'saving' });
    lane.queue = lane.queue.then(async () => {
      if (!this.canContinue(generation)) return;
      try {
        const conversationId = await this.options.persist(payload);
        if (!this.canContinue(generation)) return;
        lane.conversationId = conversationId;
        lane.failed = undefined;
        lane.pending = Math.max(0, lane.pending - 1);
        if (this.current(epoch, key)) {
          if (lane.pending > 0) this.options.onFeedback({ status: 'saving' });
          else {
            this.options.onFeedback({ status: 'saved' });
            this.options.onSaved(conversationId, epoch);
          }
        }
      } catch (error) {
        if (!this.canContinue(generation)) return;
        lane.pending = Math.max(0, lane.pending - 1);
        if (this.current(epoch, key)) {
          if (lane.pending > 0) this.options.onFeedback({ status: 'saving' });
          else {
            lane.failed = payload;
            this.options.onFeedback({
              status: 'error',
              message: error instanceof Error ? error.message : 'Conversation could not be saved.',
              retryAvailable: true,
            });
          }
        }
      }
    });
  }

  dispose() {
    this.suspend();
  }

  getActiveEpoch() {
    return this.epoch;
  }
}
