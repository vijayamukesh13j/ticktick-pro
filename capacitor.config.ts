import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ticktickpro.app',
  appName: 'TickTick Pro',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#3b66f5',
      sound: 'default',
    },
  },
};

export default config;
