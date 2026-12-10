import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  copyGoatPhotoToAppStorage,
  uploadGoatPhotoFromLocalUri,
} from '@/lib/db/goat-photo';

const STORAGE_KEY = 'bloodline.pendingGoatPhotos.v1';

export type PendingGoatPhoto = {
  animalId: string;
  farmId: string;
  localUri: string;
  failMessage: string | null;
};

async function readAll(): Promise<PendingGoatPhoto[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isPendingGoatPhoto);
  } catch {
    return [];
  }
}

async function writeAll(rows: PendingGoatPhoto[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
}

function isPendingGoatPhoto(value: unknown): value is PendingGoatPhoto {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const row = value as Partial<PendingGoatPhoto>;
  return (
    typeof row.animalId === 'string' &&
    typeof row.farmId === 'string' &&
    typeof row.localUri === 'string' &&
    (row.failMessage === null || typeof row.failMessage === 'string')
  );
}

export async function getPendingGoatPhoto(
  animalId: string,
): Promise<PendingGoatPhoto | null> {
  const rows = await readAll();
  return rows.find((row) => row.animalId === animalId) ?? null;
}

export async function upsertPendingGoatPhoto(
  input: Omit<PendingGoatPhoto, 'failMessage'> & { failMessage?: string | null },
): Promise<void> {
  const rows = await readAll();
  const next: PendingGoatPhoto = {
    animalId: input.animalId,
    farmId: input.farmId,
    localUri: input.localUri,
    failMessage: input.failMessage ?? null,
  };
  const merged = [next, ...rows.filter((row) => row.animalId !== input.animalId)];
  await writeAll(merged);
}

export async function clearPendingGoatPhoto(animalId: string): Promise<void> {
  const rows = await readAll();
  await writeAll(rows.filter((row) => row.animalId !== animalId));
}

export async function listPendingGoatPhotos(): Promise<PendingGoatPhoto[]> {
  return readAll();
}

/**
 * Saves the kid photo on the phone first, uploads when online, and never blocks kidding.
 */
export async function queueGoatPhotoUpload(input: {
  farmId: string;
  animalId: string;
  localUri: string;
  online: boolean;
}): Promise<void> {
  const storedUri = await copyGoatPhotoToAppStorage(input.localUri, input.animalId);
  await upsertPendingGoatPhoto({
    animalId: input.animalId,
    farmId: input.farmId,
    localUri: storedUri,
    failMessage: null,
  });
  if (input.online) {
    await tryUploadPendingGoatPhoto(input.animalId);
  }
}

export async function tryUploadPendingGoatPhoto(animalId: string): Promise<void> {
  const pending = await getPendingGoatPhoto(animalId);
  if (!pending) {
    return;
  }
  try {
    await uploadGoatPhotoFromLocalUri({
      farmId: pending.farmId,
      animalId: pending.animalId,
      localUri: pending.localUri,
    });
    await clearPendingGoatPhoto(animalId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Photo could not be uploaded.';
    await upsertPendingGoatPhoto({ ...pending, failMessage: message });
    throw error;
  }
}

export async function flushPendingGoatPhotoUploads(): Promise<void> {
  const rows = await readAll();
  for (const row of rows) {
    try {
      await tryUploadPendingGoatPhoto(row.animalId);
    } catch {
      // Keep other rows; farmer can retry per goat.
    }
  }
}