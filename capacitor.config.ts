import type { CapacitorConfig } from "@capacitor/cli";

const defaultProdUrl = "https://studyspace-os-final.vercel.app";
const serverUrl = process.env.CAPACITOR_SERVER_URL || defaultProdUrl;
const isLocalHttp = serverUrl.startsWith("http://");

const config: CapacitorConfig = {
  appId: "com.studyspaceos.app",
  appName: "StudySpace OS",
  webDir: "capacitor-web",
  server: {
    url: serverUrl,
    cleartext: isLocalHttp,
    allowNavigation: [
      "studyspace-os-final.vercel.app",
      "*.studyspaceos.com",
      "10.0.2.2",
      "localhost",
    ],
  },
  android: {
    allowMixedContent: isLocalHttp,
    backgroundColor: "#F5F7FA",
    captureInput: true,
    webContentsDebuggingEnabled: isLocalHttp,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: "#00A896",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: "DARK",
      backgroundColor: "#FFFFFF",
    },
  },
};

export default config;
