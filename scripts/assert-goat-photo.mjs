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

assert.match(read('lib/storage/pending-goat-photos.ts'), /queueGoatPhotoUpload/);
assert.match(read('app/(tabs)/more/breeding/add-kidding.tsx'), /GoatPhotoPicker/);
assert.match(read('lib/db/fast-kidding.ts'), /applyAnimalTagInTx/);
assert.match(read('app/(tabs)/livestock/[id].tsx'), /GoatPhotoThumb/);

console.log('assert-goat-photo: ok');