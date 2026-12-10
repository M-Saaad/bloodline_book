import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';

import { assertFarmWriteAllowed } from '@/lib/db/farm-write-guard';
import { dbNow } from '@/lib/db/now';
import { powersync } from '@/lib/powersync/system';
import { supabase } from '@/lib/supabase/client';

/** Same bucket and `{animalId}/{fileId}.{ext}` layout as the farm web app. */
export const ANIMAL_MEDIA_BUCKET = 'animal-media';

const GOAT_PHOTO_DIR = `${FileSystem.documentDirectory ?? ''}goat-photos/`;

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic']);

function extensionFromUri(uri: string, mime: string | null): string {
  const match = /\.([a-zA-Z0-9]+)(?:\?|$)/.exec(uri);
  const fromUri = match?.[1]?.toLowerCase() ?? '';
  if (fromUri && IMAGE_EXTENSIONS.has(fromUri)) {
    return fromUri === 'jpeg' ? 'jpg' : fromUri;
  }
  if (mime === 'image/png') {
    return 'png';
  }
  if (mime === 'image/webp') {
    return 'webp';
  }
  return 'jpg';
}

export function goatPhotoStoragePath(animalId: string, fileId: string, ext: string): string {
  return `${animalId}/${fileId}.${ext}`;
}

export async function ensureGoatPhotoDir(): Promise<void> {
  if (!FileSystem.documentDirectory) {
    return;
  }
  await FileSystem.makeDirectoryAsync(GOAT_PHOTO_DIR, { intermediates: true });
}

export async function copyGoatPhotoToAppStorage(
  sourceUri: string,
  animalId: string,
): Promise<string> {
  await ensureGoatPhotoDir();
  const dest = `${GOAT_PHOTO_DIR}${animalId}.jpg`;
  await FileSystem.copyAsync({ from: sourceUri, to: dest });
  return dest;
}

export async function uploadGoatPhotoBlob(input: {
  animalId: string;
  bytes: ArrayBuffer;
  mime: string;
  ext: string;
}): Promise<string> {
  const fileId = Crypto.randomUUID();
  const storagePath = goatPhotoStoragePath(input.animalId, fileId, input.ext);
  const { error } = await supabase.storage
    .from(ANIMAL_MEDIA_BUCKET)
    .upload(storagePath, input.bytes, {
      contentType: input.mime || 'image/jpeg',
      upsert: false,
    });
  if (error) {
    throw new Error(error.message);
  }
  return storagePath;
}

export async function setAnimalPhotoStoragePath(
  animalId: string,
  storagePath: string,
): Promise<void> {
  const row = await powersync.getOptional<{ farm_id: string }>(
    'SELECT farm_id FROM animals WHERE id = ?',
    [animalId],
  );
  if (!row?.farm_id) {
    throw new Error('Animal not found.');
  }
  await assertFarmWriteAllowed(String(row.farm_id));
  const now = dbNow();
  await powersync.execute(
    `UPDATE animals SET photo_storage_path = ?, updated_at = ? WHERE id = ?`,
    [storagePath, now, animalId],
  );
}

export async function uploadGoatPhotoFromLocalUri(input: {
  farmId: string;
  animalId: string;
  localUri: string;
}): Promise<string> {
  await assertFarmWriteAllowed(input.farmId);
  const info = await FileSystem.getInfoAsync(input.localUri);
  if (!info.exists) {
    throw new Error('Photo file is missing on this phone.');
  }
  const response = await fetch(input.localUri);
  const bytes = await response.arrayBuffer();
  const mime = response.headers.get('content-type');
  const ext = extensionFromUri(input.localUri, mime);
  const storagePath = await uploadGoatPhotoBlob({
    animalId: input.animalId,
    bytes,
    mime: mime || 'image/jpeg',
    ext,
  });
  await setAnimalPhotoStoragePath(input.animalId, storagePath);
  return storagePath;
}

export async function signedGoatPhotoUrl(
  storagePath: string,
  expiresIn = 3600,
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(ANIMAL_MEDIA_BUCKET)
    .createSignedUrl(storagePath, expiresIn);
  if (error) {
    return null;
  }
  return data.signedUrl;
}