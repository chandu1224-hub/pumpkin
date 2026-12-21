const devServerUrl = process.env.CAPACITOR_DEV_SERVER_URL;

const config = {
  appId: "com.pumpkin.social",
  appName: "Pumpkin",
  webDir: "dist",
  server: {
    // Production Android builds load the live Vercel app.
    // For local live reload, explicitly set CAPACITOR_DEV_SERVER_URL.
    url: devServerUrl || "https://pumpkin-ruby.vercel.app",
    ...(devServerUrl?.startsWith("http://") ? { cleartext: true } : {}),
    androidScheme: "https",
  },
};

export default config;
