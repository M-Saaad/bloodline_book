import { formatExportDate } from '@/lib/export/csv';
import type { Animal } from '@/lib/types/animals';

export type AnimalInDateFields = Pick<
  Animal,
  | 'createdAt'
  | 'dateOfBirth'
  | 'litterId'
  | 'purchasePrice'
  | 'purchasedFromId'
> & {
  inDate?: string | null;
  purchaseDate?: string | null;
};

// pragma: allowlist secret
export function resolveAnimalInDate(animal: AnimalInDateFields): string {
  if (animal.inDate) {
    return formatExportDate(animal.inDate);
  }
  if (animal.purchaseDate) {
    return formatExportDate(animal.purchaseDate);
  }
  if (animal.litterId && animal.dateOfBirth) {
    return formatExportDate(animal.dateOfBirth);
  }
  return formatExportDate(animal.createdAt);
}