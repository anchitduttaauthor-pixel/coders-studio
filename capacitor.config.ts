import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.codersstudio.app',
  appName: 'CODERS STUDIO',
  webDir: 'dist',
  android: {
    insetsHandling: 'native',
  },
};

export default config;