import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, Pressable, View } from 'react-native';

import { Text } from '@/components/ui/Text';

type GoatPhotoPickerProps = {
  label?: string;
  uri: string | null;
  onChange: (uri: string | null) => void;
  disabled?: boolean;
};

async function pickFromLibrary(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Allow photo library access to attach a picture.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    allowsEditing: true,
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
    quality: 0.85,
    allowsEditing: true,
  });
  if (result.canceled || result.assets.length < 1) {
    return null;
  }
  return result.assets[0]?.uri ?? null;
}

export function GoatPhotoPicker({
  label = 'Photo',
  uri,
  onChange,
  disabled = false,
}: GoatPhotoPickerProps) {
  function openChooser() {
    if (disabled) {
      return;
    }
    Alert.alert('Add photo', 'Take a new photo or choose one from the gallery.', [
      {
        text: 'Camera',
        onPress: () => {
          void (async () => {
            try {
              const next = await pickFromCamera();
              if (next) {
                onChange(next);
              }
            } catch (error) {
              Alert.alert(
                'Photo',
                error instanceof Error ? error.message : 'Could not take a photo.',
              );
            }
          })();
        },
      },
      {
        text: 'Gallery',
        onPress: () => {
          void (async () => {
            try {
              const next = await pickFromLibrary();
              if (next) {
                onChange(next);
              }
            } catch (error) {
              Alert.alert(
                'Photo',
                error instanceof Error ? error.message : 'Could not pick a photo.',
              );
            }
          })();
        },
      },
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
              disabled={disabled}
              className="flex-1 min-h-[48px] items-center justify-center rounded-2xl border border-gray-300 bg-white">
              <Text className="text-lg font-bold text-bloodline-600">Change photo</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange(null)}
              disabled={disabled}
              className="flex-1 min-h-[48px] items-center justify-center rounded-2xl border border-gray-300 bg-white">
              <Text className="text-lg font-bold text-gray-600">Remove</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={openChooser}
          disabled={disabled}
          className="min-h-[56px] rounded-[18px] border border-dashed border-gray-300 bg-white items-center justify-center px-4">
          <Text className="text-lg font-bold text-bloodline-600">Add photo</Text>
        </Pressable>
      )}
    </View>
  );
}