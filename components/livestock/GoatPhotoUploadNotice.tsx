import { useNetworkState } from 'expo-network';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { shouldShowPhotoUploadFailure } from '@/lib/domain/goat-photo-upload-gate';
import { deviceHasSignal } from '@/lib/domain/sync-badge';
import {
  getPendingGoatPhoto,
  tryUploadPendingGoatPhoto,
  type PendingGoatPhoto,
} from '@/lib/storage/pending-goat-photos';

type GoatPhotoUploadNoticeProps = {
  animalId: string;
  photoStoragePath: string | null;
};

export function GoatPhotoUploadNotice({
  animalId,
  photoStoragePath,
}: GoatPhotoUploadNoticeProps) {
  const network = useNetworkState();
  const online = deviceHasSignal(network);
  const [pending, setPending] = useState<PendingGoatPhoto | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setPending(await getPendingGoatPhoto(animalId));
  }, [animalId]);

  useEffect(() => {
    void refresh();
  }, [photoStoragePath, refresh]);

  const showFailure =
    !photoStoragePath &&
    pending != null &&
    shouldShowPhotoUploadFailure({
      attempts: pending.attempts,
      permissionError: pending.permissionError,
    });

  if (!showFailure) {
    return null;
  }

  async function handleRetry() {
    setRetrying(true);
    setError('');
    try {
      await tryUploadPendingGoatPhoto(animalId);
      await refresh();
    } catch (retryError) {
      setError(
        retryError instanceof Error
          ? retryError.message
          : 'Photo still not uploaded.',
      );
      await refresh();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <View className="mb-3 gap-2">
      <FormMessage
        message="Photo not uploaded. Retry when you are back online."
        tone="warning"
      />
      {error ? <FormMessage message={error} tone="error" /> : null}
      <Button
        title={retrying ? 'Uploading…' : 'Retry photo upload'}
        variant="outline"
        onPress={() => void handleRetry()}
        disabled={retrying || !online}
        className="min-h-[48px]"
      />
    </View>
  );
}