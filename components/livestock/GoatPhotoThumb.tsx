import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import { signedGoatPhotoUrl } from '@/lib/db/goat-photo';
import {
  getPendingGoatPhoto,
  type PendingGoatPhoto,
} from '@/lib/storage/pending-goat-photos';

type GoatPhotoThumbProps = {
  animalId: string;
  photoStoragePath: string | null;
  size?: number;
};

export function GoatPhotoThumb({
  animalId,
  photoStoragePath,
  size = 56,
}: GoatPhotoThumbProps) {
  const [remoteUri, setRemoteUri] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingGoatPhoto | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getPendingGoatPhoto(animalId).then((row) => {
      if (!cancelled) {
        setPending(row);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [animalId, photoStoragePath]);

  useEffect(() => {
    if (!photoStoragePath) {
      setRemoteUri(null);
      return;
    }
    let cancelled = false;
    void signedGoatPhotoUrl(photoStoragePath).then((url) => {
      if (!cancelled) {
        setRemoteUri(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [photoStoragePath]);

  const uri = pending?.localUri ?? remoteUri;
  if (!uri) {
    return <View style={{ width: size, height: size }} />;
  }

  return (
    <Image
      accessibilityLabel="Goat photo"
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: 12 }}
      resizeMode="cover"
    />
  );
}