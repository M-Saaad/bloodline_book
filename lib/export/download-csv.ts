import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { withUtf8Bom } from '@/lib/export/csv';

export async function downloadCsvFile(
  filename: string,
  csvBody: string,
): Promise<void> {
  const contents = withUtf8Bom(csvBody.replace(/^\uFEFF/, ''));

  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') {
      throw new Error('File download is not available in this environment.');
    }
    const blob = new Blob([contents], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }

  const baseDir =
    FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? null;
  if (!baseDir) {
    throw new Error('This device has no folder to save the export.');
  }

  const uri = `${baseDir}${filename}`;
  await FileSystem.writeAsStringAsync(uri, contents, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'text/csv',
    dialogTitle: filename,
    UTI: 'public.comma-separated-values-text',
  });
}