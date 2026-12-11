import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormMessage } from '@/components/ui/FormMessage';
import { Text } from '@/components/ui/Text';
import { exportCsvFileName } from '@/lib/export/csv';
import { downloadCsvFile } from '@/lib/export/download-csv';
import {
  buildFarmExportCsv,
  type FarmExportKind,
} from '@/lib/export/load-farm-export';
import { todayIso } from '@/lib/dates';
import { useFarm } from '@/providers/FarmProvider';

type ExportOption = {
  kind: FarmExportKind;
  title: string;
  description: string;
};

const EXPORT_OPTIONS: ExportOption[] = [
  {
    kind: 'herd-list',
    title: 'Herd list',
    description:
      'Tag, name, sex, breed, status, birth date, parents, in and out dates, latest weight.',
  },
  {
    kind: 'breeding-kidding',
    title: 'Breeding and kidding',
    description:
      'Each breeding with dam, sire, dates and status, plus linked kidding details.',
  },
  {
    kind: 'health-treatments',
    title: 'Health treatments',
    description:
      'Every health entry (FAMACHA, treatments, hoof trim, and more) with type, dose, and withdrawal end dates when applicable.',
  },
  {
    kind: 'weights',
    title: 'Weights',
    description: 'Every weight entry with date, goat tag, name, and weight.',
  },
  {
    kind: 'transactions',
    title: 'Transactions',
    description: 'Date, type, category, amount, currency, and note.',
  },
];

export default function ExportRecordsScreen() {
  const { activeFarm } = useFarm();
  const [busyKind, setBusyKind] = useState<FarmExportKind | null>(null);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'error' | 'success'>('error');

  async function handleExport(kind: FarmExportKind) {
    if (!activeFarm) {
      return;
    }
    setMessage('');
    setBusyKind(kind);
    try {
      const csv = await buildFarmExportCsv(
        activeFarm.id,
        activeFarm.currency,
        kind,
      );
      const filename = exportCsvFileName(activeFarm.name, kind, todayIso());
      await downloadCsvFile(filename, csv);
      setTone('success');
      setMessage('Export ready — use your share or download prompt to save the file.');
    } catch (error) {
      setTone('error');
      setMessage(
        error instanceof Error ? error.message : 'Export failed. Try again.',
      );
    } finally {
      setBusyKind(null);
    }
  }

  if (!activeFarm) {
    return (
      <ScrollView
        className="flex-1 bg-paper"
        contentContainerClassName="px-5 pt-2 pb-10">
        <Text className="text-base text-gray-600">
          Choose a farm before exporting records.
        </Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-paper"
      contentContainerClassName="px-5 pt-2 pb-10 gap-3.5">
      <Card className="px-[18px] py-4 gap-2">
        <Text className="text-base text-gray-600">
          Download CSV files for{' '}
          <Text className="font-extrabold text-ink">{activeFarm.name}</Text>.
          Exports use data saved on this device, so they work offline. Team
          emails and invites are never included.
        </Text>
      </Card>

      <View className="gap-3">
        {EXPORT_OPTIONS.map((option) => (
          <Card key={option.kind} className="px-[18px] py-4 gap-3">
            <View className="gap-1">
              <Text className="text-[19px] font-extrabold text-ink">
                {option.title}
              </Text>
              <Text className="text-base text-gray-600">
                {option.description}
              </Text>
            </View>
            <Button
              title={
                busyKind === option.kind ? 'Preparing…' : `Download ${option.title} CSV`}
              onPress={() => handleExport(option.kind)}
              disabled={busyKind != null}
            />
          </Card>
        ))}
      </View>

      <FormMessage message={message} tone={tone} />
    </ScrollView>
  );
}