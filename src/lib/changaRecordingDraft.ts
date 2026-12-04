export type ChangaRecordingDraft = { clip: Blob; captureId: string };

type LocalRecording = ChangaRecordingDraft & {
  key: string;
  owner: string;
  item: string;
  savedAt: number;
};

const DB_NAME = 'samiati-changa-recordings';
const STORE = 'recordings';
const DRAFT_AGE_MS = 7 * 24 * 60 * 60_000;

async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'key' });
      store.createIndex('by_owner', 'owner');
      store.createIndex('by_owner_saved', ['owner', 'savedAt']);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = operation(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error('Audio draft storage was interrupted.'));
    });
  } finally {
    db.close();
  }
}

function recordingKey(owner: string, item: string) {
  return JSON.stringify([owner, item]);
}

export async function readRecordingDraft(
  owner: string,
  item: string
): Promise<ChangaRecordingDraft | null> {
  const entry: LocalRecording | undefined = await transaction('readonly', (store) =>
    store.get(recordingKey(owner, item))
  );
  if (entry && Date.now() - entry.savedAt > DRAFT_AGE_MS) {
    await deleteRecordingDraft(owner, item);
    return null;
  }
  return entry ?? null;
}

export async function saveRecordingDraft(owner: string, item: string, value: ChangaRecordingDraft) {
  await transaction('readwrite', (store) =>
    store.put({ ...value, key: recordingKey(owner, item), owner, item, savedAt: Date.now() })
  );
}

export async function deleteRecordingDraft(owner: string, item: string) {
  await transaction('readwrite', (store) => store.delete(recordingKey(owner, item)));
}

export async function clearRecordingDrafts(owner: string) {
  const keys = await transaction('readonly', (store) => store.index('by_owner').getAllKeys(owner));
  await Promise.all(keys.map((key) => transaction('readwrite', (store) => store.delete(key))));
}

export async function recentRecordingTaskIds(owner: string): Promise<string[]> {
  const now = Date.now();
  const range = IDBKeyRange.bound([owner, now - DRAFT_AGE_MS], [owner, now]);
  const keys = await transaction('readonly', (store) =>
    store.index('by_owner_saved').getAllKeys(range, 100)
  );
  return keys.reverse().flatMap((key) => {
    const [, item] = JSON.parse(String(key)) as [string, string];
    return item.startsWith('task:') ? [item.slice('task:'.length)] : [];
  });
}
