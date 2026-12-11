import * as Crypto from 'expo-crypto';

import { assertFarmWriteAllowed } from '@/lib/db/farm-write-guard';
import { dbNow } from '@/lib/db/now';
import { powersync } from '@/lib/powersync/system';
import { supabase } from '@/lib/supabase/client';

/** Same bucket and `{animalId}/{fileId}.{ext}` layout as the farm web app. */
export const ANIMAL_MEDIA_BUCKET = 'animal-media';

export function goatPhotoStoragePath(animalId: string, fileId: string, ext: string): string {
  return `${animalId}/${fileId}.${ext}`;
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