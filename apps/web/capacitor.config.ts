import type { CapacitorConfig } from "@capacitor/cli"

/**
 * HISAB360 Android shell (personal use — no Play Store).
 *
 * The native app is a thin Capacitor wrapper around the live web app,
 * so login, cloud sync and every feature stay identical to the
 * website and updates ship with the web deployment. `webDir` is only
 * a placeholder bundle shown before the remote URL loads; all real
 * content comes from `server.url`.
 */
const config: CapacitorConfig = {
  appId: "com.sabbir.hisab360",
  appName: "HISAB360",
  webDir: "public",
  server: {
    url: "https://web-liart-eight-62.vercel.app",
    androidScheme: "https",
    cleartext: false,
  },
  android: {
    backgroundColor: "#0b1321",
  },
}

export default config
