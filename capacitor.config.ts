import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tomasgodoy.clixhubes',
  appName: 'ClixHub ES',
  webDir: 'out',
  android: {
    backgroundColor: '#090b10',
    allowMixedContent: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
