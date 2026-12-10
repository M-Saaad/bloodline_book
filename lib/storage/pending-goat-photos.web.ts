import { assertFarmWriteAllowed } from '@/lib/db/farm-write-guard';
import {
  setAnimalPhotoStoragePath,
  uploadGoatPhotoBlob,
} from '@/lib/db/goat-photo';

const DB_NAME = 'bloodline-goat-photos';
const STORE = 'pending';
const DB_VERSION = 1;

export type PendingGoatPhoto = {
  animalId: string;
  farmId: string;
  localUri: string;
  failMessage: string | null;
};

type StoredPendingGoatPhoto = {
  animalId: string;
  farmId: string;
  blob: Blob;
  failMessage: string | null;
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
  return {
    animalId: row.animalId,
    farmId: row.farmId,
    localUri: URL.createObjectURL(row.blob),
    failMessage: row.failMessage,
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
  });
  if (input.online) {
    try {
      await tryUploadPendingGoatPhoto(input.animalId);
    } catch {
      // Photo is in IndexedDB. The kid page offers retry.
    }
  }
}

export async function tryUploadPendingGoatPhoto(animalId: string): Promise<void> {
  const row = await readRow(animalId);
  if (!row) {
    return;
  }
  try {
    await assertFarmWriteAllowed(row.farmId);
    const bytes = await row.blob.arrayBuffer();
    const storagePath = await uploadGoatPhotoBlob({
      animalId: row.animalId,
      bytes,
      mime: 'image/jpeg',
      ext: 'jpg',
    });
    await setAnimalPhotoStoragePath(row.animalId, storagePath);
    await clearPendingGoatPhoto(animalId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Photo could not be uploaded.';
    await writeRow({ ...row, failMessage: message });
    throw error;
  }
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