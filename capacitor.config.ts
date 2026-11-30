import type { CapacitorConfig } from '@capacitor/cli';

// quiero agregar i splash screen, donde va?
const config: CapacitorConfig = {
  appId: 'io.ionic.starter',
  appName: 'DorigaNews',
  webDir: 'dist',
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_CROP",
      showSpinner: false
    }
  }
};

export default config;
