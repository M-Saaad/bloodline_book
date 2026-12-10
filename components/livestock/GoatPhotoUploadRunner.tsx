import { useNetworkState } from 'expo-network';
import { useEffect, useRef } from 'react';

import { deviceHasSignal } from '@/lib/domain/sync-badge';
import { flushPendingGoatPhotoUploads } from '@/lib/storage/pending-goat-photos';

/** Tries pending kid photo uploads when the phone comes back online. */
export function GoatPhotoUploadRunner() {
  const network = useNetworkState();
  const online = deviceHasSignal(network);
  const wasOnline = useRef(online);

  useEffect(() => {
    if (online && !wasOnline.current) {
      void flushPendingGoatPhotoUploads();
    }
    wasOnline.current = online;
  }, [online]);

  useEffect(() => {
    if (online) {
      void flushPendingGoatPhotoUploads();
    }
  }, [online]);

  return null;
}