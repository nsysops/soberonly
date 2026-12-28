import type { ConfigContext, ExpoConfig } from 'expo/config';

const FACE_ID_USAGE =
  'SoberOnly uses Face ID to lock the app and protect your private recovery notes on this device.';

const CALENDAR_USAGE =
  'SoberOnly adds your selected plans to Apple Calendar with an optional discreet title.';

const DISCREET_ICONS = [
  {
    name: 'ClassicSun',
    label: 'Classic Sun',
    iosIcon: './assets/icons/classic-sun.png',
    androidIcon: './assets/icons/classic-sun.png',
    isDefault: true,
  },
  {
    name: 'QuietPath',
    label: 'Quiet Path',
    iosIcon: './assets/icons/quiet-path.png',
    androidIcon: './assets/icons/quiet-path.png',
    isDefault: false,
  },
  {
    name: 'CalendarMark',
    label: 'Calendar Mark',
    iosIcon: './assets/icons/calendar-mark.png',
    androidIcon: './assets/icons/calendar-mark.png',
    isDefault: false,
  },
  {
    name: 'WarmHorizon',
    label: 'Warm Horizon',
    iosIcon: './assets/icons/warm-horizon.png',
    androidIcon: './assets/icons/warm-horizon.png',
    isDefault: false,
  },
];

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'SoberOnly',
  slug: 'soberonly',
  scheme: 'soberonly',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  backgroundColor: '#F7F5F0',
  // Location, tracking, and Contacts permissions are intentionally omitted:
  // Travel Mode uses device timezone only (zero GPS), and Quick Support stores a
  // manually entered trusted friend locally without reading the system address book.
  ios: {
    bundleIdentifier: 'com.soberonly.app',
    supportsTablet: true,
    associatedDomains: ['applinks:soberonly.com', 'applinks:www.soberonly.com'],
    infoPlist: {
      NSFaceIDUsageDescription: FACE_ID_USAGE,
      NSCalendarsUsageDescription: CALENDAR_USAGE,
      NSCalendarsFullAccessUsageDescription: CALENDAR_USAGE,
      ITSAppUsesNonExemptEncryption: false,
      UIUserInterfaceStyle: 'Light',
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeEmailAddress',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeUserID',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
      ],
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1', '1C8F.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
          NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
          NSPrivacyAccessedAPITypeReasons: ['E174.1'],
        },
      ],
    },
  },
  android: {
    package: 'com.soberonly.app',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#F7F5F0',
    },
    permissions: [
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.READ_CALENDAR',
      'android.permission.WRITE_CALENDAR',
      'android.permission.POST_NOTIFICATIONS',
    ],
    blockedPermissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'com.google.android.gms.permission.AD_ID',
    ],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          {
            scheme: 'https',
            host: 'soberonly.com',
            pathPrefix: '/app',
          },
          {
            scheme: 'https',
            host: 'www.soberonly.com',
            pathPrefix: '/app',
          },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-local-authentication',
      {
        faceIDPermission: FACE_ID_USAGE,
      },
    ],
    [
      'expo-calendar',
      {
        calendarPermission: CALENDAR_USAGE,
      },
    ],
    [
      'expo-notifications',
      {
        color: '#FF5A2C',
        defaultChannel: 'reminders',
      },
    ],
    'expo-localization',
    'expo-sqlite',
    'expo-font',
    'expo-status-bar',
    [
      './plugins/withDiscreetAppIcons',
      {
        icons: DISCREET_ICONS,
      },
    ],
    [
      './plugins/withSoberOnlyWidgets',
      {
        appGroup: 'group.com.soberonly.app',
        discreetByDefault: true,
      },
    ],
  ],
  experiments: {
    typedRoutes: false,
  },
  ...(process.env.EAS_PROJECT_ID
    ? {
        extra: {
          eas: {
            projectId: process.env.EAS_PROJECT_ID,
          },
        },
      }
    : {}),
});
