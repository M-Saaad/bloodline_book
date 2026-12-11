import { getAnimalsByFarm } from '@/lib/db/animals';
import { mapBreed } from '@/lib/db/mappers';
import {
  getBreedingEventsForFarm,
  getKiddingEventsForFarm,
} from '@/lib/db/breeding';
import { getHealthRecordsForFarm } from '@/lib/db/health';
import { getTransactionsForFarm } from '@/lib/db/transactions';
import type { LatestWeight, WeightLogExportRow } from '@/lib/export/farm-csv';
import {
  breedingKiddingCsv,
  buildBreedingKiddingRows,
  buildHealthTreatmentRows,
  buildHerdListRows,
  buildTransactionRows,
  buildWeightRows,
  healthTreatmentsCsv,
  herdListCsv,
  transactionsCsv,
  weightsCsv,
} from '@/lib/export/farm-csv';
import { powersync } from '@/lib/powersync/system';
import type { Animal, Breed } from '@/lib/types/animals';
import type { KiddingEvent } from '@/lib/types/breeding';

export type FarmExportKind =
  | 'herd-list'
  | 'breeding-kidding'
  | 'health-treatments'
  | 'weights'
  | 'transactions';

async function loadBreedsByIdForAnimals(
  animals: Animal[],
): Promise<Map<string, Breed>> {
  const ids = [
    ...new Set(
      animals
        .map((animal) => animal.breedPrimaryId)
        .filter((id): id is string => id != null && id !== ''),
    ),
  ];
  if (ids.length === 0) {
    return new Map();
  }
  const placeholders = ids.map(() => '?').join(', ');
  const rows = await powersync.getAll<Record<string, unknown>>(
    `SELECT * FROM breeds WHERE id IN (${placeholders})`,
    ids,
  );
  return new Map(rows.map((row) => {
    const breed = mapBreed(row);
    return [breed.id, breed] as const;
  }));
}

function animalsByIdMap(animals: Animal[]) {
  return new Map(
    animals.map((animal) => [
      animal.id,
      {
        id: animal.id,
        name: animal.name,
        tagNumber: animal.tagNumber,
      },
    ]),
  );
}

async function loadLatestWeightsByAnimal(
  farmId: string,
): Promise<Map<string, LatestWeight>> {
  const rows = await powersync.getAll<Record<string, unknown>>(
    `SELECT wl.animal_id,
            wl.weight_value,
            wl.weight_unit,
            substr(COALESCE(ws.date, a.date_of_birth), 1, 10) AS weighed_date,
            wl.created_at
     FROM weight_logs wl
     JOIN animals a ON a.id = wl.animal_id
     LEFT JOIN weigh_sessions ws ON ws.id = wl.weigh_session_id
     WHERE wl.farm_id = ?
     ORDER BY COALESCE(ws.date, a.date_of_birth) DESC, wl.created_at DESC`,
    [farmId],
  );

  const latest = new Map<string, LatestWeight>();
  for (const row of rows) {
    const animalId = String(row.animal_id);
    if (latest.has(animalId)) {
      continue;
    }
    latest.set(animalId, {
      weightValue: Number(row.weight_value),
      weightUnit: String(row.weight_unit),
      date: String(row.weighed_date),
    });
  }
  return latest;
}

async function loadWeightLogExportRows(
  farmId: string,
): Promise<WeightLogExportRow[]> {
  const rows = await powersync.getAll<Record<string, unknown>>(
    `SELECT substr(COALESCE(ws.date, a.date_of_birth), 1, 10) AS log_date,
            a.tag_number,
            a.name,
            wl.weight_value,
            wl.weight_unit
     FROM weight_logs wl
     JOIN animals a ON a.id = wl.animal_id
     LEFT JOIN weigh_sessions ws ON ws.id = wl.weigh_session_id
     WHERE wl.farm_id = ?
     ORDER BY log_date DESC, wl.created_at DESC`,
    [farmId],
  );

  return rows.map((row) => ({
    date: String(row.log_date),
    tag: row.tag_number != null ? String(row.tag_number) : '',
    name: row.name != null ? String(row.name) : '',
    weight: Number(row.weight_value),
    weightUnit: String(row.weight_unit),
  }));
}

export async function buildFarmExportCsv(
  farmId: string,
  currency: string,
  kind: FarmExportKind,
): Promise<string> {
  const animals = await getAnimalsByFarm(farmId, 'all');
  const breedsById = await loadBreedsByIdForAnimals(animals);
  const animalsById = animalsByIdMap(animals);

  switch (kind) {
    case 'herd-list': {
      const latestWeightByAnimalId = await loadLatestWeightsByAnimal(farmId);
      const rows = buildHerdListRows({
        animals,
        breedsById,
        animalsById,
        latestWeightByAnimalId,
      });
      return herdListCsv(rows);
    }
    case 'breeding-kidding': {
      const [breedings, kiddings] = await Promise.all([
        getBreedingEventsForFarm(farmId),
        getKiddingEventsForFarm(farmId),
      ]);
      const kiddingsById = new Map<string, KiddingEvent>(
        kiddings.map((event) => [event.id, event]),
      );
      const rows = buildBreedingKiddingRows({
        breedings,
        kiddings,
        kiddingsById,
        animalsById,
      });
      return breedingKiddingCsv(rows);
    }
    case 'health-treatments': {
      const records = await getHealthRecordsForFarm(farmId);
      const rows = buildHealthTreatmentRows({ records, animalsById });
      return healthTreatmentsCsv(rows);
    }
    case 'weights': {
      const logs = await loadWeightLogExportRows(farmId);
      return weightsCsv(buildWeightRows(logs));
    }
    case 'transactions': {
      const transactions = await getTransactionsForFarm(farmId);
      const rows = buildTransactionRows(transactions, currency);
      return transactionsCsv(rows);
    }
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}