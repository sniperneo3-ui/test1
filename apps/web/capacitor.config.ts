import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.triviaduel.game',
  appName: 'Trivia Duel',
  webDir: 'out',
  server: {
    androidScheme: 'https'
  }
};

export default config;
