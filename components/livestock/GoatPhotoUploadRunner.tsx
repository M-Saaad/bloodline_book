import { useNetworkState } from 'expo-network';
import { useEffect, useRef } from 'react';

import { PHOTO_UPLOAD_RETRY_INTERVAL_MS } from '@/lib/domain/goat-photo-upload-gate';
import { deviceHasSignal } from '@/lib/domain/sync-badge';
import { powersync } from '@/lib/powersync/system';
import {
  flushPendingGoatPhotoUploads,
  listPendingGoatPhotos,
} from '@/lib/storage/pending-goat-photos';

async function retryPendingPhotosIfAny(): Promise<void> {
  const pending = await listPendingGoatPhotos();
  if (pending.length === 0) {
    return;
  }
  await flushPendingGoatPhotoUploads();
}

/** Uploads pending kid photos after the herd queue drains, and again while any remain. */
export function GoatPhotoUploadRunner() {
  const network = useNetworkState();
  const online = deviceHasSignal(network) === true;
  const wasOnline = useRef(false);

  useEffect(() => {
    let wasUploading = powersync.currentStatus?.uploading === true;
    return powersync.registerListener({
      statusChanged(status) {
        const uploading = status.uploading === true;
        if (wasUploading && !uploading) {
          void flushPendingGoatPhotoUploads();
        }
        wasUploading = uploading;
      },
    });
  }, []);

  useEffect(() => {
    if (online && !wasOnline.current) {
      void flushPendingGoatPhotoUploads();
    }
    wasOnline.current = online;
  }, [online]);

  useEffect(() => {
    if (!online) {
      return;
    }
    const timer = setInterval(() => {
      void retryPendingPhotosIfAny();
    }, PHOTO_UPLOAD_RETRY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [online]);

  return null;
}