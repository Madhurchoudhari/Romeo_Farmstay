import fs from 'node:fs';
import path from 'node:path';
import type { ExpoConfig, ConfigContext } from 'expo/config';

const googleServicesJson = path.resolve(__dirname, 'google-services.json');
const googleServicePlist = path.resolve(__dirname, 'GoogleService-Info.plist');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Romeo Farmstay Admin',
  slug: 'romeo-farmstay-admin',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  scheme: 'romeoadmin',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.romeofarmstay.admin',
    infoPlist: {
      NSFaceIDUsageDescription: 'Unlock Romeo Farmstay Admin using Face ID.',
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
      'expo-local-authentication',
      { faceIDPermission: 'Allow Romeo Farmstay Admin to use Face ID.' },
    ],
    [
      'expo-notifications',
      {
        color: '#1F4D3A',
      },
    ],
  ],
});
