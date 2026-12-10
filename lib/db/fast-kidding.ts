import * as Crypto from 'expo-crypto';

import type { Transaction } from '@powersync/common';

import { dbNow } from '@/lib/db/now';
import { applyAnimalTagInTx, currentUserId } from '@/lib/db/tag-history';
import { normalizeTagValue } from '@/lib/domain/tag-history';
import {
  applyFastKidding,
  markDoeOpenThisSeason,
  prepareFastKidding,
  undoFastKidding,
  type FastKidDraft,
  type FastKiddingResult,
} from '@/lib/domain/fast-kidding';
import { assertFarmWriteAllowed, assertFarmWriteAllowedForKidding } from '@/lib/db/farm-write-guard';
import { powersync } from '@/lib/powersync/system';

export async function saveFastKidding(
  farmId: string,
  input: {
    damId: string;
    kidDate: string;
    kids: readonly FastKidDraft[];
    breedingEventId?: string | null;
    weaningDays?: number | null;
    weightUnit: 'lb' | 'kg';
    damLabel: string;
    damNewFarmTag?: string | null;
  },
): Promise<FastKiddingResult> {
  const prepared = prepareFastKidding({
    damId: input.damId,
    kidDate: input.kidDate,
    kids: input.kids,
  });
  if (!prepared.ok) {
    throw new Error(prepared.message);
  }

  await assertFarmWriteAllowed(farmId);

  const createdBy = await currentUserId();
  const now = dbNow();

  const damNewFarmTag = normalizeTagValue(input.damNewFarmTag);

  return powersync.writeTransaction(async (tx: Transaction) => {
    const result = await applyFastKidding(tx, {
      farmId,
      damId: input.damId,
      kidDate: input.kidDate,
      kids: prepared.kids,
      breedingEventId: input.breedingEventId,
      weaningDays: input.weaningDays,
      weightUnit: input.weightUnit,
      damLabel: input.damLabel,
      createdBy,
      now,
      newId: () => Crypto.randomUUID(),
    });
    if (damNewFarmTag) {
      const damRow = await tx.getOptional<{ tag_number: string | null }>(
        'SELECT tag_number FROM animals WHERE id = ?',
        [input.damId],
      );
      const currentTag = normalizeTagValue(damRow?.tag_number);
      await applyAnimalTagInTx(tx, {
        farmId,
        animalId: input.damId,
        action: currentTag ? 'replace' : 'add',
        kind: 'farm_tag',
        value: damNewFarmTag,
        note: null,
        today: input.kidDate,
        createdBy,
      });
    }
    return result;
  });
}

export async function undoSavedFastKidding(kiddingId: string): Promise<void> {
  await assertFarmWriteAllowedForKidding(kiddingId);
  const now = dbNow();
  await powersync.writeTransaction(async (tx: Transaction) => {
    await undoFastKidding(tx, { kiddingId, now });
  });
}

export async function markDoeOpenForSeason(
  farmId: string,
  animalId: string,
  seasonStart: string,
): Promise<void> {
  await assertFarmWriteAllowed(farmId);
  const createdBy = await currentUserId();
  const now = dbNow();
  await powersync.writeTransaction(async (tx: Transaction) => {
    await markDoeOpenThisSeason(tx, {
      farmId,
      animalId,
      seasonStart,
      createdBy,
      now,
      newId: () => Crypto.randomUUID(),
    });
  });
}
