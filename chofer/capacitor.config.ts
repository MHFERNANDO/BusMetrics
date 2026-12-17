import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ec.busmetrics.chofer',
  appName: 'BusMetrics Chofer',
  webDir: 'www',
  server: {
    // Permite llamar al backend por http en la red local durante el desarrollo
    androidScheme: 'http',
    cleartext: true,
  },
};

export default config;
