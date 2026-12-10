import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
assert.doesNotMatch(nativePending, /indexedDB/);

const webPending = read('lib/storage/pending-goat-photos.web.ts');
assert.match(webPending, /indexedDB\.open/);
assert.match(webPending, /blob: Blob/);
assert.match(webPending, /clearPendingGoatPhotos/);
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

console.log('assert-goat-photo: ok');