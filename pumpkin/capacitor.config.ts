import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.pumpkin.social",
  appName: "Pumpkin",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
};

export default config;
