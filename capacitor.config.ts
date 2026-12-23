import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kovlen.bunkline',
  appName: 'Bunkline',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#f6f6f2',
  },
  android: {
    backgroundColor: '#f6f6f2',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 250,
      backgroundColor: '#14181F',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;
