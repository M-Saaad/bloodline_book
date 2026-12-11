import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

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

const STORAGE_KEY = 'bloodline.pendingGoatPhotos.v1';
const GOAT_PHOTO_DIR = `${FileSystem.documentDirectory ?? ''}goat-photos/`;

export type PendingGoatPhoto = {
  animalId: string;
  farmId: string;
  localUri: string;
  failMessage: string | null;
  attempts: number;
  permissionError: boolean;
};

type StoredPendingGoatPhoto = PendingGoatPhoto;

async function readAll(): Promise<StoredPendingGoatPhoto[]> {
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

async function writeAll(rows: StoredPendingGoatPhoto[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
}

function isPendingGoatPhoto(value: unknown): value is StoredPendingGoatPhoto {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const row = value as Partial<StoredPendingGoatPhoto>;
  return (
    typeof row.animalId === 'string' &&
    typeof row.farmId === 'string' &&
    typeof row.localUri === 'string' &&
    (row.failMessage === null || typeof row.failMessage === 'string') &&
    (row.attempts == null || typeof row.attempts === 'number') &&
    (row.permissionError == null || typeof row.permissionError === 'boolean')
  );
}

function withAttemptFields(row: StoredPendingGoatPhoto): PendingGoatPhoto {
  const attempts = typeof row.attempts === 'number' ? row.attempts : row.failMessage ? 1 : 0;
  return {
    animalId: row.animalId,
    farmId: row.farmId,
    localUri: row.localUri,
    failMessage: row.failMessage,
    attempts,
    permissionError: row.permissionError === true,
  };
}

async function copyGoatPhotoToAppStorage(
  sourceUri: string,
  animalId: string,
): Promise<string> {
  if (FileSystem.documentDirectory) {
    await FileSystem.makeDirectoryAsync(GOAT_PHOTO_DIR, { intermediates: true });
  }
  const dest = `${GOAT_PHOTO_DIR}${animalId}.jpg`;
  await FileSystem.copyAsync({ from: sourceUri, to: dest });
  return dest;
}

export async function getPendingGoatPhoto(
  animalId: string,
): Promise<PendingGoatPhoto | null> {
  const rows = await readAll();
  const row = rows.find((item) => item.animalId === animalId);
  return row ? withAttemptFields(row) : null;
}

export async function clearPendingGoatPhoto(animalId: string): Promise<void> {
  const rows = await readAll();
  await writeAll(rows.filter((row) => row.animalId !== animalId));
}

export async function clearPendingGoatPhotos(animalIds: readonly string[]): Promise<void> {
  const drop = new Set(animalIds);
  const rows = await readAll();
  await writeAll(rows.filter((row) => !drop.has(row.animalId)));
}

export async function listPendingGoatPhotos(): Promise<PendingGoatPhoto[]> {
  const rows = await readAll();
  return rows.map(withAttemptFields);
}

/**
 * Saves the kid photo on the device first. Upload failure stays on the kid page
 * and does not fail the local save.
 */
export async function queueGoatPhotoUpload(input: {
  farmId: string;
  animalId: string;
  localUri: string;
  online: boolean;
}): Promise<void> {
  const storedUri = await copyGoatPhotoToAppStorage(input.localUri, input.animalId);
  const rows = await readAll();
  const next: StoredPendingGoatPhoto = {
    animalId: input.animalId,
    farmId: input.farmId,
    localUri: storedUri,
    failMessage: null,
    attempts: 0,
    permissionError: false,
  };
  await writeAll([next, ...rows.filter((row) => row.animalId !== input.animalId)]);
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
  const pending = await getPendingGoatPhoto(animalId);
  if (!pending) {
    return;
  }
  const outcome = await uploadPhotoAfterHerdQueue({
    readQueueCount: readHerdUploadCount,
    upload: async () => {
      await assertFarmWriteAllowed(pending.farmId);
      const info = await FileSystem.getInfoAsync(pending.localUri);
      if (!info.exists) {
        throw new Error('Photo file is missing on this phone.');
      }
      const response = await fetch(pending.localUri);
      const bytes = await response.arrayBuffer();
      const storagePath = await uploadGoatPhotoBlob({
        animalId: pending.animalId,
        bytes,
        mime: 'image/jpeg',
        ext: 'jpg',
      });
      await setAnimalPhotoStoragePath(pending.animalId, storagePath);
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
      const pending = await getPendingGoatPhoto(animalId);
      if (!pending) {
        throw error;
      }
      const message =
        error instanceof Error ? error.message : 'Photo could not be uploaded.';
      const rows = await readAll();
      await writeAll(
        rows.map((row) =>
          row.animalId === animalId
            ? {
                ...withAttemptFields(row),
                failMessage: message,
                attempts: withAttemptFields(row).attempts + 1,
                permissionError: isPermissionOrRlsError(error),
              }
            : row,
        ),
      );
      throw error;
    }
  });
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