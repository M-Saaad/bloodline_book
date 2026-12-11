import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Longest side cap. Smaller photos stay their size and are still saved as JPEG. */
export const GOAT_PHOTO_MAX_WIDTH = 1200;
export const GOAT_PHOTO_JPEG_COMPRESS = 0.7;

/**
 * Resize to at most 1200 px wide and save as JPEG.
 * JPEG output also converts iPhone HEIC, which the animal-media bucket rejects.
 */
export async function resizeGoatPhoto(uri: string): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  const original = await context.renderAsync();
  const image =
    original.width > GOAT_PHOTO_MAX_WIDTH
      ? await context.resize({ width: GOAT_PHOTO_MAX_WIDTH }).renderAsync()
      : original;
  const saved = await image.saveAsync({
    compress: GOAT_PHOTO_JPEG_COMPRESS,
    format: SaveFormat.JPEG,
  });
  return saved.uri;
}