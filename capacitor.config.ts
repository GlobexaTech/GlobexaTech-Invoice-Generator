import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Config for `npx cap add android` / `npx cap sync`.
 * Install the Capacitor packages first — see README → Android / Play Store.
 */
const config: CapacitorConfig = {
  appId: "com.globexatech.invoicegenerator",
  appName: "GlobexaTech Invoice Generator",
  webDir: "dist",
};

export default config;
