import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Bloodline Book',
  owner: 'bloodline-books-team',
  slug: 'blood-line-book-app',
  scheme: 'bloodlinebook',
  extra: {
    eas: {
      projectId: 'b3bb8e1d-c845-4c51-a31c-f26f59ee6512',
    },
  },
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.bloodlinebook.app',
  },
  android: {
    adaptiveIcon: {
      backgroundColor: '#A8321F',
      foregroundImage: './assets/images/adaptive-icon-foreground.png',
      backgroundImage: './assets/images/adaptive-icon-background.png',
      monochromeImage: './assets/images/adaptive-icon-monochrome.png',
    },
    package: 'com.bloodlinebook.app',
    predictiveBackGestureEnabled: false,
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    '@react-native-community/datetimepicker',
    'expo-router',
    [
      'expo-image-picker',
      {
        photosPermission:
          'Bloodline Book uses photos to identify kids at kidding.',
        cameraPermission:
          'Bloodline Book uses the camera to photograph kids at kidding.',
      },
    ],
    [
      'expo-splash-screen',
      {
        // Transparent logo on the same paper color as the first screen, so
        // there is no color jump when the splash hands over to the app.
        image: './assets/images/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#f6f2ee',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
};

export default config;
