import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Image, Platform, Pressable, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { resizeGoatPhoto } from '@/lib/media/resize-goat-photo';

type GoatPhotoPickerProps = {
  label?: string;
  uri: string | null;
  onChange: (uri: string | null) => void;
  disabled?: boolean;
};

function pickErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function reportPickError(message: string) {
  if (Platform.OS === 'web') {
    window.alert(message);
    return;
  }
  Alert.alert('Photo', message);
}

async function pickFromLibrary(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Allow photo library access to attach a picture.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    allowsEditing: Platform.OS !== 'web',
  });
  if (result.canceled || result.assets.length < 1) {
    return null;
  }
  return result.assets[0]?.uri ?? null;
}

async function pickFromCamera(): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Allow camera access to take a picture.');
  }
  const result = await ImagePicker.launchCameraAsync({
    quality: 1,
    allowsEditing: true,
  });
  if (result.canceled || result.assets.length < 1) {
    return null;
  }
  return result.assets[0]?.uri ?? null;
}

async function pickResized(source: 'library' | 'camera'): Promise<string | null> {
  const raw = source === 'camera' ? await pickFromCamera() : await pickFromLibrary();
  if (!raw) {
    return null;
  }
  return resizeGoatPhoto(raw);
}

export function GoatPhotoPicker({
  label = 'Photo',
  uri,
  onChange,
  disabled = false,
}: GoatPhotoPickerProps) {
  const [busy, setBusy] = useState(false);

  async function choose(source: 'library' | 'camera') {
    setBusy(true);
    try {
      const next = await pickResized(source);
      if (next) {
        onChange(next);
      }
    } catch (error) {
      reportPickError(pickErrorMessage(error, 'Could not add the photo.'));
    } finally {
      setBusy(false);
    }
  }

  function openChooser() {
    if (disabled || busy) {
      return;
    }
    if (Platform.OS === 'web') {
      void choose('library');
      return;
    }
    Alert.alert('Add photo', 'Take a new photo or choose one from the gallery.', [
      { text: 'Camera', onPress: () => void choose('camera') },
      { text: 'Gallery', onPress: () => void choose('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return (
    <View className="mb-3">
      <Text className="text-base font-bold text-ink mb-2">
        {label}{' '}
        <Text className="font-medium text-gray-500">optional</Text>
      </Text>
      {uri ? (
        <View className="gap-2">
          <Image
            accessibilityLabel="Kid photo preview"
            source={{ uri }}
            className="w-full h-48 rounded-[18px] bg-gray-100"
            resizeMode="cover"
          />
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              onPress={openChooser}
              disabled={disabled || busy}
              className="flex-1 min-h-[48px] items-center justify-center rounded-2xl border border-gray-300 bg-white">
              <Text className="text-lg font-bold text-bloodline-600">
                {busy ? 'Preparing…' : 'Change photo'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange(null)}
              disabled={disabled || busy}
              className="flex-1 min-h-[48px] items-center justify-center rounded-2xl border border-gray-300 bg-white">
              <Text className="text-lg font-bold text-gray-600">Remove</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={openChooser}
          disabled={disabled || busy}
          className="min-h-[56px] rounded-[18px] border border-dashed border-gray-300 bg-white items-center justify-center px-4">
          <Text className="text-lg font-bold text-bloodline-600">
            {busy ? 'Preparing…' : 'Add photo'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}