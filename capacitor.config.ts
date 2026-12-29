import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shici.ios',
  appName: '拾词',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    scheme: 'Shici',
    backgroundColor: '#f6f5f1',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile'
  },
  server: {
    iosScheme: 'capacitor',
    androidScheme: 'https'
  }
};

export default config;
