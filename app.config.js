const { withAndroidManifest } = require('expo/config-plugins');
const packageJson = require('./package.json');

const withOptionalWifiFeature = (config) => {
  return withAndroidManifest(config, (manifestConfig) => {
    const manifest = manifestConfig.modResults.manifest;
    const usesFeatures = manifest['uses-feature'] || [];
    const wifiFeatureName = 'android.hardware.wifi';
    const existingFeature = usesFeatures.find(
      (item) => item.$?.['android:name'] === wifiFeatureName,
    );

    if (existingFeature) {
      existingFeature.$['android:required'] = 'false';
    } else {
      usesFeatures.push({
        $: {
          'android:name': wifiFeatureName,
          'android:required': 'false',
        },
      });
    }

    manifest['uses-feature'] = usesFeatures;
    return manifestConfig;
  });
};

const getAppVariant = () => {
  return process.env.APP_VARIANT || 'production';
};

const variant = getAppVariant();

const getPackageName = () => {
  if (variant === 'development') return 'com.habitmoney.dev';
  if (variant === 'preview') return 'com.habitmoney.preview';
  return 'com.finhabit';
};

const getAppName = () => {
  const baseName = 'Habit Money';
  if (variant === 'development') return `${baseName} (Dev)`;
  if (variant === 'preview') return `${baseName} (Preview)`;
  return baseName;
};

const getIcon = () => {
  if (variant === 'development') return './assets/images/icon-dev.png';
  if (variant === 'preview') return './assets/images/icon-preview.png';
  return './assets/images/icon.png';
};

const getAdaptiveForeground = () => {
  if (variant === 'development')
    return './assets/images/android-icon-foreground-dev.png';
  if (variant === 'preview')
    return './assets/images/android-icon-foreground-preview.png';
  return './assets/images/android-icon-foreground.png';
};

const getGoogleReversedSchemes = () => {
  const schemes = new Set();
  const explicitIosScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME;
  if (explicitIosScheme) {
    schemes.add(explicitIosScheme);
  }
  const clientIds = [
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  ].filter(Boolean);
  for (const clientId of clientIds) {
    const suffix = '.apps.googleusercontent.com';
    if (clientId.endsWith(suffix)) {
      const prefix = clientId.slice(0, -suffix.length);
      if (prefix) {
        schemes.add(`com.googleusercontent.apps.${prefix}`);
      }
    }
  }
  return Array.from(schemes);
};

const googleReversedSchemes = getGoogleReversedSchemes();

module.exports = {
  expo: {
    name: getAppName(),
    slug: 'fin-habit',
    version: packageJson.version,
    orientation: 'default',
    icon: getIcon(),
    scheme:
      googleReversedSchemes.length > 0
        ? ['habitmoney', ...googleReversedSchemes]
        : 'habitmoney',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    jsEngine: 'hermes',
    // ios: {
    //   supportsTablet: true,
    //   bundleIdentifier: getPackageName(),
    //   jsEngine: 'hermes',
    //   googleServicesFile: './GoogleService-Info.plist',
    // },
    android: {
      adaptiveIcon: {
        backgroundColor: '#22C55E',
        foregroundImage: getAdaptiveForeground(),
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: true,
      softwareKeyboardLayoutMode: 'resize',
      package: getPackageName(),
      playStoreUrl: `https://play.google.com/store/apps/details?id=${getPackageName()}`,
      googleServicesFile:
        process.env.GOOGLE_SERVICES_JSON || './google-services.json',
      jsEngine: 'hermes',
    },
    web: {
      output: 'static',
      favicon: './assets/images/favicon.png',
    },
    plugins: [
      withOptionalWifiFeature,
      '@react-native-firebase/app',
      '@react-native-firebase/crashlytics',
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 300,
          resizeMode: 'contain',
          backgroundColor: '#F8FAFC',
          dark: {
            backgroundColor: '#040908',
          },
        },
      ],
      'expo-sqlite',
      'expo-router',
      'expo-font',
      'expo-image',
      'expo-sharing',
      'expo-web-browser',
      [
        'react-native-google-mobile-ads',
        {
          androidAppId:
            process.env.ADMOB_ANDROID_APP_ID ||
            'ca-app-pub-3940256099942544~3347511713',
          iosAppId:
            process.env.ADMOB_IOS_APP_ID ||
            'ca-app-pub-3940256099942544~1458002511',
        },
      ],
      [
        'expo-build-properties',
        {
          android: {
            enableProguardInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
          },
        },
      ],
      'expo-localization',
      'expo-local-authentication',
      'expo-secure-store',
      'expo-background-task',
      [
        'expo-notifications',
        {
          icon: './assets/images/notification-icon.png',
          color: '#22C55E',
        },
      ],
      [
        'react-native-android-widget',
        {
          widgets: [
            {
              name: 'HabitMoneyWidget',
              label: 'Habit Money Status',
              minWidth: '180dp',
              minHeight: '110dp',
              updatePeriodMillis: 1800000,
              resizeMode: 'horizontal|vertical',
            },
          ],
        },
      ],
    ],
    experiments: {
      reactCompiler: true,
    },
    extra: {
      eas: {
        projectId: 'bed3f721-6ec2-417a-8e38-4d5f66778b4d',
      },
      googleDrive: {
        androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
        webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
      },
    },
  },
};
