import { resolveAnimalInDate } from '@/lib/export/animal-in-date';
import {
  formatExportDate,
  rowsToCsv,
  withUtf8Bom,
} from '@/lib/export/csv';
import { withdrawalClearDate } from '@/lib/domain/health';
import type { Animal, Breed } from '@/lib/types/animals';
import type { BreedingEvent, KiddingEvent } from '@/lib/types/breeding';
import type { Transaction } from '@/lib/types/finances';
import type { HealthRecord } from '@/lib/types/health';

export const HERD_LIST_COLUMNS = [
  'tag',
  'name',
  'sex',
  'breed',
  'status',
  'birth_date',
  'dam_tag',
  'dam_name',
  'dam_external_name',
  'sire_tag',
  'sire_name',
  'sire_external_name',
  'in_date',
  'out_date',
  'latest_weight',
  'latest_weight_unit',
  'latest_weight_date',
] as const;

export type LatestWeight = {
  weightValue: number;
  weightUnit: string;
  date: string;
};

export type WeightLogExportRow = {
  date: string;
  tag: string;
  name: string;
  weight: number;
  weightUnit: string;
};

type AnimalRef = Pick<Animal, 'id' | 'name' | 'tagNumber'>;

function animalTagName(
  animalId: string | null,
  animalsById: Map<string, AnimalRef>,
): { tag: string; name: string } {
  if (!animalId) {
    return { tag: '', name: '' };
  }
  const animal = animalsById.get(animalId);
  return {
    tag: animal?.tagNumber ?? '',
    name: animal?.name ?? '',
  };
}

function breedName(
  breedPrimaryId: string | null,
  breedsById: Map<string, Breed>,
): string {
  if (!breedPrimaryId) {
    return '';
  }
  return breedsById.get(breedPrimaryId)?.name ?? '';
}

export function buildHerdListRows(input: {
  animals: Animal[];
  breedsById: Map<string, Breed>;
  animalsById: Map<string, AnimalRef>;
  latestWeightByAnimalId: Map<string, LatestWeight>;
}): Record<string, unknown>[] {
  return input.animals.map((animal) => {
    const dam = animal.damId
      ? animalTagName(animal.damId, input.animalsById)
      : { tag: '', name: '' };
    const sire = animal.sireId
      ? animalTagName(animal.sireId, input.animalsById)
      : { tag: '', name: '' };
    const latest = input.latestWeightByAnimalId.get(animal.id);
    return {
      tag: animal.tagNumber ?? '',
      name: animal.name ?? '',
      sex: animal.sex,
      breed: breedName(animal.breedPrimaryId, input.breedsById),
      status: animal.status,
      birth_date: formatExportDate(animal.dateOfBirth),
      dam_tag: animal.damId ? dam.tag : '',
      dam_name: animal.damId ? dam.name : '',
      dam_external_name: animal.damId ? '' : (animal.damExternalName ?? ''),
      sire_tag: animal.sireId ? sire.tag : '',
      sire_name: animal.sireId ? sire.name : '',
      sire_external_name: animal.sireId
        ? ''
        : (animal.sireExternalName ?? ''),
      in_date: resolveAnimalInDate(animal),
      out_date: formatExportDate(animal.outDate),
      latest_weight: latest != null ? latest.weightValue : '',
      latest_weight_unit: latest?.weightUnit ?? '',
      latest_weight_date: latest != null ? formatExportDate(latest.date) : '',
    };
  });
}

export function herdListCsv(rows: Record<string, unknown>[]): string {
  return withUtf8Bom(rowsToCsv(HERD_LIST_COLUMNS, rows));
}

const BREEDING_COLUMNS = [
  'record_type',
  'breeding_id',
  'dam_tag',
  'dam_name',
  'sire_tag',
  'sire_name',
  'sire_external_name',
  'bred_date',
  'exposure_end_date',
  'due_date',
  'due_window_start',
  'due_window_end',
  'status',
  'confirmed_date',
  'confirm_method',
  'kidding_id',
  'kid_date',
  'kids_born',
  'kids_surviving',
  'kidding_ease',
  'kidding_outcome',
  'notes',
] as const;

function kiddingOutcome(event: KiddingEvent): string {
  const born = event.kidsBorn;
  const surviving = event.kidsSurviving;
  if (surviving == null) {
    return `${born} born`;
  }
  if (surviving === born) {
    return `${born} born, all surviving`;
  }
  return `${born} born, ${surviving} surviving`;
}

export function buildBreedingKiddingRows(input: {
  breedings: BreedingEvent[];
  kiddings: KiddingEvent[];
  kiddingsById: Map<string, KiddingEvent>;
  animalsById: Map<string, AnimalRef>;
}): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  const kiddingIdsOnBreeding = new Set<string>();

  for (const breeding of input.breedings) {
    const dam = animalTagName(breeding.damId, input.animalsById);
    const sire = animalTagName(breeding.sireId, input.animalsById);
    const kidding =
      breeding.kiddingEventId != null
        ? input.kiddingsById.get(breeding.kiddingEventId)
        : undefined;
    if (kidding) {
      kiddingIdsOnBreeding.add(kidding.id);
    }
    rows.push({
      record_type: 'breeding',
      breeding_id: breeding.id,
      dam_tag: dam.tag,
      dam_name: dam.name,
      sire_tag: sire.tag,
      sire_name: sire.name,
      sire_external_name: breeding.sireExternalName ?? '',
      bred_date: formatExportDate(breeding.bredDate),
      exposure_end_date: formatExportDate(breeding.exposureEndDate),
      due_date: formatExportDate(breeding.dueDate),
      due_window_start: formatExportDate(breeding.dueWindowStart),
      due_window_end: formatExportDate(breeding.dueWindowEnd),
      status: breeding.status,
      confirmed_date: formatExportDate(breeding.confirmedDate),
      confirm_method: breeding.confirmMethod ?? '',
      kidding_id: kidding?.id ?? '',
      kid_date: kidding != null ? formatExportDate(kidding.kidDate) : '',
      kids_born: kidding?.kidsBorn ?? '',
      kids_surviving: kidding?.kidsSurviving ?? '',
      kidding_ease: kidding?.kiddingEase ?? '',
      kidding_outcome: kidding != null ? kiddingOutcome(kidding) : '',
      notes: breeding.notes ?? '',
    });
  }

  for (const kidding of input.kiddings) {
    if (kiddingIdsOnBreeding.has(kidding.id)) {
      continue;
    }
    const dam = animalTagName(kidding.damId, input.animalsById);
    const sire = animalTagName(kidding.sireId, input.animalsById);
    rows.push({
      record_type: 'kidding',
      breeding_id: '',
      dam_tag: dam.tag,
      dam_name: dam.name,
      sire_tag: sire.tag,
      sire_name: sire.name,
      sire_external_name: kidding.sireExternalName ?? '',
      bred_date: '',
      exposure_end_date: '',
      due_date: '',
      due_window_start: '',
      due_window_end: '',
      status: '',
      confirmed_date: '',
      confirm_method: '',
      kidding_id: kidding.id,
      kid_date: formatExportDate(kidding.kidDate),
      kids_born: kidding.kidsBorn,
      kids_surviving: kidding.kidsSurviving ?? '',
      kidding_ease: kidding.kiddingEase ?? '',
      kidding_outcome: kiddingOutcome(kidding),
      notes: kidding.notes ?? '',
    });
  }

  return rows;
}

export function breedingKiddingCsv(rows: Record<string, unknown>[]): string {
  return withUtf8Bom(rowsToCsv(BREEDING_COLUMNS, rows));
}

export const HEALTH_COLUMNS = [
  'date',
  'goat_tag',
  'goat_name',
  'type',
  'treatment_or_product',
  'dose',
  'famacha_score',
  'meat_withdrawal_end_date',
  'milk_withdrawal_end_date',
  'notes',
] as const;

function healthTreatmentLabel(record: HealthRecord): string {
  if (record.productName?.trim()) {
    return record.productName.trim();
  }
  return record.kind;
}

function resolveMeatWithdrawalEnd(record: HealthRecord): string {
  const days =
    record.meatWithdrawalDays ??
    record.withdrawalDays ??
    null;
  if (days == null || days <= 0) {
    return '';
  }
  return formatExportDate(withdrawalClearDate(record.date, days) ?? '') ?? '';
}

function resolveMilkWithdrawalEnd(record: HealthRecord): string {
  const days =
    record.milkWithdrawalDays ??
    record.withdrawalDays ??
    null;
  if (days == null || days <= 0) {
    return '';
  }
  return formatExportDate(withdrawalClearDate(record.date, days) ?? '') ?? '';
}

export function buildHealthTreatmentRows(input: {
  records: HealthRecord[];
  animalsById: Map<string, AnimalRef>;
}): Record<string, unknown>[] {
  return input.records.map((record) => {
    const goat = animalTagName(record.animalId, input.animalsById);
    return {
      date: formatExportDate(record.date),
      goat_tag: goat.tag,
      goat_name: goat.name,
      type: record.kind,
      treatment_or_product: healthTreatmentLabel(record),
      dose: record.dosage ?? '',
      famacha_score:
        record.famachaScore != null ? record.famachaScore : '',
      meat_withdrawal_end_date: resolveMeatWithdrawalEnd(record),
      milk_withdrawal_end_date: resolveMilkWithdrawalEnd(record),
      notes: record.notes ?? '',
    };
  });
}

export function healthTreatmentsCsv(rows: Record<string, unknown>[]): string {
  return withUtf8Bom(rowsToCsv(HEALTH_COLUMNS, rows));
}

const WEIGHT_COLUMNS = [
  'date',
  'goat_tag',
  'goat_name',
  'weight',
  'weight_unit',
] as const;

export function buildWeightRows(
  logs: WeightLogExportRow[],
): Record<string, unknown>[] {
  return logs.map((log) => ({
    date: formatExportDate(log.date),
    goat_tag: log.tag,
    goat_name: log.name,
    weight: log.weight,
    weight_unit: log.weightUnit,
  }));
}

export function weightsCsv(rows: Record<string, unknown>[]): string {
  return withUtf8Bom(rowsToCsv(WEIGHT_COLUMNS, rows));
}

const TRANSACTION_COLUMNS = [
  'date',
  'type',
  'category',
  'amount',
  'currency',
  'note',
] as const;

export function buildTransactionRows(
  transactions: Transaction[],
  currency: string,
): Record<string, unknown>[] {
  return transactions.map((tx) => ({
    date: formatExportDate(tx.date),
    type: tx.kind,
    category: tx.category,
    amount: tx.amount,
    currency,
    note: tx.notes ?? '',
  }));
}

export function transactionsCsv(rows: Record<string, unknown>[]): string {
  return withUtf8Bom(rowsToCsv(TRANSACTION_COLUMNS, rows));
}