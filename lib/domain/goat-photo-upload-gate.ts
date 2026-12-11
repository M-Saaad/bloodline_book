/** How long a photo waits for the herd upload queue before staying pending. */
export const PHOTO_UPLOAD_QUEUE_TIMEOUT_MS = 60_000;

/** How often to look at the PowerSync upload queue while waiting. */
export const PHOTO_UPLOAD_QUEUE_POLL_MS = 400;

/** Automatic retry while a photo is still on the device and the phone is online. */
export const PHOTO_UPLOAD_RETRY_INTERVAL_MS = 2 * 60 * 1000;

/** Permission and row-level security failures stay quiet until this many tries. */
export const PHOTO_UPLOAD_NOTICE_AFTER_ATTEMPTS = 3;

const tails = new Map<string, Promise<void>>();

export function serializeGoatPhotoUpload(
  animalId: string,
  run: () => Promise<void>,
): Promise<void> {
  const previous = tails.get(animalId) ?? Promise.resolve();
  const next = previous.then(run, run);
  tails.set(
    animalId,
    next.then(
      () => undefined,
      () => undefined,
    ),
  );
  return next;
}

export function isPermissionOrRlsError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const record = error as { code?: unknown; status?: unknown; statusCode?: unknown; message?: unknown };
    const code = record.code ?? record.statusCode ?? record.status;
    if (code === '42501' || code === 42501 || code === '403' || code === 403 || code === '401' || code === 401) {
      return true;
    }
    if (typeof record.message === 'string' && permissionText(record.message)) {
      return true;
    }
  }
  if (error instanceof Error && permissionText(error.message)) {
    return true;
  }
  return false;
}

function permissionText(message: string): boolean {
  return /row-level security|permission denied|42501|unauthorized|not authorized/i.test(message);
}

/**
 * Show the kid-page note after a real failure immediately, and after a
 * permission or row-level security failure only once it has happened 3 times.
 */
export function shouldShowPhotoUploadFailure(input: {
  attempts: number;
  permissionError: boolean;
}): boolean {
  if (input.attempts < 1) {
    return false;
  }
  if (!input.permissionError) {
    return true;
  }
  return input.attempts >= PHOTO_UPLOAD_NOTICE_AFTER_ATTEMPTS;
}

export type PhotoUploadQueueWait = 'ready' | 'timeout';

/**
 * Poll until the PowerSync upload queue is empty.
 * A count above zero means the new kid is still only on this phone.
 * Storage will refuse the photo until that row has uploaded.
 * A timeout leaves the photo pending and does not set an error.
 */
export async function waitForEmptyUploadQueue(input: {
  readQueueCount: () => Promise<number>;
  timeoutMs?: number;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}): Promise<PhotoUploadQueueWait> {
  const timeoutMs = input.timeoutMs ?? PHOTO_UPLOAD_QUEUE_TIMEOUT_MS;
  const pollMs = input.pollMs ?? PHOTO_UPLOAD_QUEUE_POLL_MS;
  const sleep = input.sleep ?? defaultSleep;
  const now = input.now ?? Date.now;
  const started = now();

  for (;;) {
    let count = Number.POSITIVE_INFINITY;
    try {
      count = await input.readQueueCount();
    } catch {
      count = Number.POSITIVE_INFINITY;
    }
    if (count === 0) {
      return 'ready';
    }
    const elapsed = now() - started;
    if (elapsed >= timeoutMs) {
      return 'timeout';
    }
    const remaining = timeoutMs - elapsed;
    await sleep(Math.min(pollMs, remaining));
  }
}

/**
 * Upload only after the herd queue is empty.
 * Returns `pending` on timeout without calling `upload`.
 */
export async function uploadPhotoAfterHerdQueue(input: {
  readQueueCount: () => Promise<number>;
  upload: () => Promise<void>;
  timeoutMs?: number;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}): Promise<'uploaded' | 'pending'> {
  const gate = await waitForEmptyUploadQueue(input);
  if (gate === 'timeout') {
    return 'pending';
  }
  await input.upload();
  return 'uploaded';
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}