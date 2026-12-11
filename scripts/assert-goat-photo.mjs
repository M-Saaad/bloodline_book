import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isPermissionOrRlsError,
  PHOTO_UPLOAD_NOTICE_AFTER_ATTEMPTS,
  PHOTO_UPLOAD_QUEUE_TIMEOUT_MS,
  PHOTO_UPLOAD_RETRY_INTERVAL_MS,
  shouldShowPhotoUploadFailure,
  uploadPhotoAfterHerdQueue,
} from '../lib/domain/goat-photo-upload-gate.ts';

const order = [];
let herdQueue = 2;
const uploaded = await uploadPhotoAfterHerdQueue({
  readQueueCount: async () => {
    order.push(`queue:${herdQueue}`);
    const count = herdQueue;
    if (herdQueue > 0) {
      herdQueue -= 1;
    }
    return count;
  },
  upload: async () => {
    assert.equal(herdQueue, 0, 'photo uploads only after the kid has left the PowerSync queue');
    order.push('upload');
  },
  timeoutMs: PHOTO_UPLOAD_QUEUE_TIMEOUT_MS,
  pollMs: 1,
  sleep: async () => {},
  now: () => 0,
});
assert.equal(uploaded, 'uploaded');
assert.deepEqual(order, ['queue:2', 'queue:1', 'queue:0', 'upload']);

let clock = 0;
let timedOutUploads = 0;
const timedOut = await uploadPhotoAfterHerdQueue({
  readQueueCount: async () => 1,
  upload: async () => {
    timedOutUploads += 1;
  },
  timeoutMs: 50,
  pollMs: 25,
  sleep: async (ms) => {
    clock += ms;
  },
  now: () => clock,
});
assert.equal(timedOut, 'pending');
assert.equal(timedOutUploads, 0);

assert.equal(isPermissionOrRlsError({ code: '42501', message: 'new row violates row-level security policy' }), true);
assert.equal(isPermissionOrRlsError(new Error('Photo file is missing on this phone.')), false);
assert.equal(shouldShowPhotoUploadFailure({ attempts: 1, permissionError: true }), false);
assert.equal(shouldShowPhotoUploadFailure({ attempts: 2, permissionError: true }), false);
assert.equal(
  shouldShowPhotoUploadFailure({
    attempts: PHOTO_UPLOAD_NOTICE_AFTER_ATTEMPTS,
    permissionError: true,
  }),
  true,
);
assert.equal(shouldShowPhotoUploadFailure({ attempts: 1, permissionError: false }), true);
assert.equal(PHOTO_UPLOAD_RETRY_INTERVAL_MS, 120_000);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

const goatPhoto = read('lib/db/goat-photo.ts');
assert.match(goatPhoto, /ANIMAL_MEDIA_BUCKET = 'animal-media'/);
assert.match(goatPhoto, /goatPhotoStoragePath\(/);
assert.match(goatPhoto, /\$\{animalId\}\/\$\{fileId\}\.\$\{ext\}/);
assert.doesNotMatch(goatPhoto, /expo-file-system/);

const nativePending = read('lib/storage/pending-goat-photos.ts');
assert.match(nativePending, /expo-file-system\/legacy/);
assert.match(nativePending, /copyAsync/);
assert.match(nativePending, /clearPendingGoatPhotos/);
assert.match(nativePending, /uploadPhotoAfterHerdQueue/);
const nativeUpload = nativePending.slice(nativePending.indexOf('async function uploadPendingGoatPhotoNow'));
assert.ok(nativeUpload.indexOf('uploadPhotoAfterHerdQueue') < nativeUpload.indexOf('uploadGoatPhotoBlob'));
assert.doesNotMatch(nativePending, /indexedDB/);

const webPending = read('lib/storage/pending-goat-photos.web.ts');
assert.match(webPending, /indexedDB\.open/);
assert.match(webPending, /blob: Blob/);
assert.match(webPending, /clearPendingGoatPhotos/);
assert.match(webPending, /uploadPhotoAfterHerdQueue/);
const webUpload = webPending.slice(webPending.indexOf('async function uploadPendingGoatPhotoNow'));
assert.ok(webUpload.indexOf('uploadPhotoAfterHerdQueue') < webUpload.indexOf('uploadGoatPhotoBlob'));
assert.doesNotMatch(webPending, /expo-file-system/);
assert.doesNotMatch(webPending, /AsyncStorage/);
assert.doesNotMatch(webPending, /btoa|base64/);

const resize = read('lib/media/resize-goat-photo.ts');
assert.match(resize, /GOAT_PHOTO_MAX_WIDTH = 1200/);
assert.match(resize, /GOAT_PHOTO_JPEG_COMPRESS = 0\.7/);
assert.match(resize, /SaveFormat\.JPEG/);
assert.match(resize, /resize\(\{ width: GOAT_PHOTO_MAX_WIDTH \}\)/);

const picker = read('components/livestock/GoatPhotoPicker.tsx');
assert.match(picker, /Platform\.OS === 'web'/);
assert.match(picker, /launchImageLibraryAsync/);
assert.match(picker, /resizeGoatPhoto/);
assert.match(picker, /Alert\.alert/);

const kidding = read('app/(tabs)/more/breeding/add-kidding.tsx');
assert.match(kidding, /await queueGoatPhotoUpload/);
assert.match(kidding, /await clearPendingGoatPhotos\(kidIds\)/);
assert.match(kidding, /Photo not saved, add it from the kid's page/);

const migration = read('supabase/migrations/0021_animal_media_storage_policies.sql');
assert.match(migration, /a\.id::text = \(storage\.foldername\(name\)\)\[1\]/);
assert.match(migration, /animal_media_select/);
assert.match(migration, /animal_media_insert/);
assert.match(migration, /animal_media_update/);
assert.match(migration, /animal_media_delete/);
assert.match(migration, /'owner', 'manager', 'hand'/);
assert.match(migration, /role in \('owner', 'manager'\)/);
assert.doesNotMatch(migration, /::uuid/);

assert.match(read('lib/db/fast-kidding.ts'), /applyAnimalTagInTx/);
assert.match(read('app/(tabs)/livestock/[id].tsx'), /GoatPhotoThumb/);
assert.match(read('components/livestock/GoatPhotoUploadRunner.tsx'), /statusChanged/);
assert.match(read('components/livestock/GoatPhotoUploadRunner.tsx'), /PHOTO_UPLOAD_RETRY_INTERVAL_MS/);
assert.match(read('components/livestock/GoatPhotoUploadNotice.tsx'), /shouldShowPhotoUploadFailure/);

console.log('assert-goat-photo: ok');