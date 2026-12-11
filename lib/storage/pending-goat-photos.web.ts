import { assertFarmWriteAllowed } from '@/lib/db/farm-write-guard';
import {
  setAnimalPhotoStoragePath,
  uploadGoatPhotoBlob,
} from '@/lib/db/goat-photo';
import {
  isPermissionOrRlsError,
  serializeGoatPhotoUpload,
  uploadPhotoAfterHerdQueue,
} from '@/lib/domain/goat-photo-upload-gate';
import { powersync } from '@/lib/powersync/system';

const DB_NAME = 'bloodline-goat-photos';
const STORE = 'pending';
const DB_VERSION = 1;

export type PendingGoatPhoto = {
  animalId: string;
  farmId: string;
  localUri: string;
  failMessage: string | null;
  attempts: number;
  permissionError: boolean;
};

type StoredPendingGoatPhoto = {
  animalId: string;
  farmId: string;
  blob: Blob;
  failMessage: string | null;
  attempts?: number;
  permissionError?: boolean;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'animalId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open photo storage.'));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Photo storage failed.'));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, mode);
    const finished = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Photo storage failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('Photo storage was cancelled.'));
    });
    void finished.catch(() => undefined);
    const result = await run(tx.objectStore(STORE));
    await finished;
    return result;
  } finally {
    db.close();
  }
}

async function readRow(animalId: string): Promise<StoredPendingGoatPhoto | null> {
  return withStore('readonly', (store) =>
    requestToPromise(store.get(animalId) as IDBRequest<StoredPendingGoatPhoto | undefined>),
  ).then((row) => (row?.blob ? row : null));
}

async function writeRow(row: StoredPendingGoatPhoto): Promise<void> {
  await withStore('readwrite', async (store) => {
    await requestToPromise(store.put(row));
  });
}

function toPending(row: StoredPendingGoatPhoto): PendingGoatPhoto {
  const attempts = typeof row.attempts === 'number' ? row.attempts : row.failMessage ? 1 : 0;
  return {
    animalId: row.animalId,
    farmId: row.farmId,
    localUri: URL.createObjectURL(row.blob),
    failMessage: row.failMessage,
    attempts,
    permissionError: row.permissionError === true,
  };
}

export async function getPendingGoatPhoto(
  animalId: string,
): Promise<PendingGoatPhoto | null> {
  const row = await readRow(animalId);
  return row ? toPending(row) : null;
}

export async function clearPendingGoatPhoto(animalId: string): Promise<void> {
  await withStore('readwrite', async (store) => {
    await requestToPromise(store.delete(animalId));
  });
}

export async function clearPendingGoatPhotos(animalIds: readonly string[]): Promise<void> {
  await withStore('readwrite', async (store) => {
    for (const animalId of animalIds) {
      await requestToPromise(store.delete(animalId));
    }
  });
}

export async function listPendingGoatPhotos(): Promise<PendingGoatPhoto[]> {
  const rows = await withStore('readonly', (store) =>
    requestToPromise(store.getAll() as IDBRequest<StoredPendingGoatPhoto[]>),
  );
  return rows.filter((row) => row.blob).map(toPending);
}

/**
 * Stores the resized JPEG in IndexedDB. Upload failure stays on the kid page.
 */
export async function queueGoatPhotoUpload(input: {
  farmId: string;
  animalId: string;
  localUri: string;
  online: boolean;
}): Promise<void> {
  const response = await fetch(input.localUri);
  if (!response.ok) {
    throw new Error('Could not read the photo on this phone.');
  }
  const blob = await response.blob();
  if (blob.size < 1) {
    throw new Error('Could not read the photo on this phone.');
  }
  await writeRow({
    animalId: input.animalId,
    farmId: input.farmId,
    blob,
    failMessage: null,
    attempts: 0,
    permissionError: false,
  });
  if (input.online) {
    void tryUploadPendingGoatPhoto(input.animalId).catch(() => undefined);
  }
}

async function readHerdUploadCount(): Promise<number> {
  try {
    const stats = await powersync.getUploadQueueStats();
    return stats.count;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

async function uploadPendingGoatPhotoNow(animalId: string): Promise<void> {
  const row = await readRow(animalId);
  if (!row) {
    return;
  }
  const outcome = await uploadPhotoAfterHerdQueue({
    readQueueCount: readHerdUploadCount,
    upload: async () => {
      const current = await readRow(animalId);
      if (!current) {
        return;
      }
      await assertFarmWriteAllowed(current.farmId);
      const bytes = await current.blob.arrayBuffer();
      const storagePath = await uploadGoatPhotoBlob({
        animalId: current.animalId,
        bytes,
        mime: 'image/jpeg',
        ext: 'jpg',
      });
      await setAnimalPhotoStoragePath(current.animalId, storagePath);
      await clearPendingGoatPhoto(animalId);
    },
  });
  if (outcome === 'pending') {
    return;
  }
}

export async function tryUploadPendingGoatPhoto(animalId: string): Promise<void> {
  return serializeGoatPhotoUpload(animalId, async () => {
    try {
      await uploadPendingGoatPhotoNow(animalId);
    } catch (error) {
      const row = await readRow(animalId);
      if (!row) {
        throw error;
      }
      const message =
        error instanceof Error ? error.message : 'Photo could not be uploaded.';
      const attempts = (typeof row.attempts === 'number' ? row.attempts : 0) + 1;
      await writeRow({
        ...row,
        failMessage: message,
        attempts,
        permissionError: isPermissionOrRlsError(error),
      });
      throw error;
    }
  });
}

export async function flushPendingGoatPhotoUploads(): Promise<void> {
  const rows = await withStore('readonly', (store) =>
    requestToPromise(store.getAll() as IDBRequest<StoredPendingGoatPhoto[]>),
  );
  for (const row of rows) {
    try {
      await tryUploadPendingGoatPhoto(row.animalId);
    } catch {
      // Keep other rows; farmer can retry per goat.
    }
  }
}