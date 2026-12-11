import assert from 'node:assert/strict';

import { csvCell, rowsToCsv, UTF8_BOM, withUtf8Bom } from '@/lib/export/csv.ts';
import {
  HERD_LIST_COLUMNS,
  buildHerdListRows,
  herdListCsv,
} from '@/lib/export/farm-csv.ts';

assert.equal(csvCell(null), '');
assert.equal(csvCell('plain'), 'plain');
assert.equal(csvCell('a,b'), '"a,b"');
assert.equal(csvCell('say "hi"'), '"say ""hi"""');
assert.equal(csvCell('line\nbreak'), '"line\nbreak"');

const bomCsv = withUtf8Bom(rowsToCsv(['col'], [{ col: 'x' }]));
assert.ok(bomCsv.startsWith(UTF8_BOM));

const herdRows = buildHerdListRows({
  animals: [
    {
      id: 'a1',
      farmId: 'f1',
      name: 'Daisy',
      tagNumber: 'T1',
      officialId: null,
      photoStoragePath: null,
      breedPrimaryId: 'b1',
      breedPercentage: null,
      sex: 'female',
      dateOfBirth: '2024-03-01',
      status: 'active',
      lifecycleStage: 'adult',
      purpose: null,
      damId: null,
      damExternalName: 'Outside dam',
      sireId: null,
      sireExternalName: null,
      litterId: null,
      registrationBody: null,
      registrationNumber: null,
      tattoo: null,
      color: null,
      birthOrder: null,
      purchasePrice: null,
      soldPrice: null,
      purchasedFromId: null,
      outDate: null,
      notes: null,
      createdAt: '2024-01-15T12:00:00.000Z',
      updatedAt: '2024-01-15T12:00:00.000Z',
    },
  ],
  breedsById: new Map([
    [
      'b1',
      { id: 'b1', farmId: 'f1', name: 'Nubian', segment: 'dairy' },
    ],
  ]),
  animalsById: new Map(),
  latestWeightByAnimalId: new Map([
    ['a1', { weightValue: 120, weightUnit: 'lb', date: '2026-06-01' }],
  ]),
});

const herdCsv = herdListCsv(herdRows);
assert.ok(herdCsv.startsWith(UTF8_BOM));
const headerLine = herdCsv.split('\n')[0].replace(UTF8_BOM, '');
assert.equal(headerLine, HERD_LIST_COLUMNS.join(','));
assert.ok(!/email/i.test(herdCsv));
assert.match(herdCsv, /Daisy/);
assert.match(herdCsv, /Outside dam/);
assert.match(herdCsv, /120/);

console.log('assert-export-app-csv: ok');