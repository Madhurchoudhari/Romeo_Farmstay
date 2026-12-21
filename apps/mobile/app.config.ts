import fs from 'node:fs';
import path from 'node:path';
import type { ExpoConfig, ConfigContext } from 'expo/config';

const googleServicesJson = path.resolve(__dirname, 'google-services.json');
const googleServicePlist = path.resolve(__dirname, 'GoogleService-Info.plist');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Roamio Farmstay Admin',
  slug: 'romeo-farmstay-admin',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  scheme: 'romeoadmin',
  splash: {
    backgroundColor: '#234735',
    resizeMode: 'contain',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.romeofarmstay.admin',
    infoPlist: {
      NSFaceIDUsageDescription: 'Unlock Roamio Farmstay Admin using Face ID.',
    },
    ...(fs.existsSync(googleServicePlist) ? { googleServicesFile: './GoogleServiceInfo.plist' } : {}),
  },
  android: {
    package: 'com.romeofarmstay.admin',
    permissions: ['USE_BIOMETRIC', 'USE_FINGERPRINT', 'POST_NOTIFICATIONS'],
    ...(fs.existsSync(googleServicesJson) ? { googleServicesFile: './google-services.json' } : {}),
  },
  plugins: [
    'expo-secure-store',
    [
      'expo-image-picker',
      {
        photosPermission:
          'Allow Roamio Farmstay Admin to access your photos to send them in chat.',
      },
    ],
    [
      'expo-document-picker',
      {
        iCloudContainerEnvironment: 'Production',
      },
    ],
    [
      'expo-local-authentication',
      { faceIDPermission: 'Allow Roamio Farmstay Admin to use Face ID.' },
    ],
    [
      'expo-notifications',
      {
        color: '#234735',
      },
    ],
  ],
});
