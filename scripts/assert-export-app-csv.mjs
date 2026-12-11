import assert from 'node:assert/strict';

import { csvCell, rowsToCsv, UTF8_BOM, withUtf8Bom } from '@/lib/export/csv.ts';
import {
  HEALTH_COLUMNS,
  HERD_LIST_COLUMNS,
  buildHealthTreatmentRows,
  buildHerdListRows,
  healthTreatmentsCsv,
  herdListCsv,
} from '@/lib/export/farm-csv.ts';

assert.equal(csvCell(null), '');
assert.equal(csvCell('plain'), 'plain');
assert.equal(csvCell('a,b'), '"a,b"');
assert.equal(csvCell('say "hi"'), '"say ""hi"""');
assert.equal(csvCell('line\nbreak'), '"line\nbreak"');

const bomCsv = withUtf8Bom(rowsToCsv(['col'], [{ col: 'x' }]));
assert.ok(bomCsv.startsWith(UTF8_BOM));

const baseAnimal = {
  officialId: null,
  photoStoragePath: null,
  breedPercentage: null,
  sex: 'female',
  status: 'active',
  lifecycleStage: 'adult',
  purpose: null,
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
  updatedAt: '2024-01-15T12:00:00.000Z',
};

const herdRows = buildHerdListRows({
  animals: [
    {
      ...baseAnimal,
      id: 'a1',
      farmId: 'f1',
      name: 'Daisy',
      tagNumber: 'T1',
      breedPrimaryId: 'b1',
      dateOfBirth: '2024-03-01',
      damId: null,
      damExternalName: 'Outside dam',
      sireId: null,
      sireExternalName: null,
      createdAt: '2024-01-15T12:00:00.000Z',
    },
    {
      ...baseAnimal,
      id: 'a2',
      farmId: 'f1',
      name: 'Buckaroo',
      tagNumber: 'T2',
      breedPrimaryId: 'boer',
      dateOfBirth: '2023-01-01',
      damId: null,
      damExternalName: null,
      sireId: null,
      sireExternalName: 'Outside buck',
      createdAt: '2025-06-01T12:00:00.000Z',
    },
  ],
  breedsById: new Map([
    ['b1', { id: 'b1', farmId: null, name: 'Nubian', segment: 'dairy' }],
    [
      'boer',
      { id: 'boer', farmId: null, name: 'Boer', segment: 'meat' },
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
assert.match(herdCsv, /Boer/);
assert.match(herdCsv, /Outside buck/);

const boerRow = herdRows.find((row) => row.name === 'Buckaroo');
assert.ok(boerRow);
assert.equal(boerRow.breed, 'Boer');
assert.equal(boerRow.sire_external_name, 'Outside buck');

const healthRows = buildHealthTreatmentRows({
  records: [
    {
      id: 'h1',
      farmId: 'f1',
      animalId: 'a1',
      date: '2026-02-10',
      kind: 'famacha',
      famachaScore: 4,
      productName: null,
      dosage: null,
      withdrawalDays: null,
      meatWithdrawalDays: null,
      milkWithdrawalDays: null,
      route: null,
      lotNumber: null,
      notes: 'Eyelids pale',
      createdAt: '2026-02-10T12:00:00.000Z',
      updatedAt: '2026-02-10T12:00:00.000Z',
    },
  ],
  animalsById: new Map([
    ['a1', { id: 'a1', name: 'Daisy', tagNumber: 'T1' }],
  ]),
});

const healthCsv = healthTreatmentsCsv(healthRows);
const healthHeader = healthCsv.split('\n')[0].replace(UTF8_BOM, '');
assert.equal(healthHeader, HEALTH_COLUMNS.join(','));
assert.equal(healthRows[0].famacha_score, 4);
assert.equal(healthRows[0].notes, 'Eyelids pale');
assert.match(healthCsv, /famacha/);
assert.match(healthCsv, /Eyelids pale/);

console.log('assert-export-app-csv: ok');