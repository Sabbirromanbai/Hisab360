import type { MetadataRoute } from "next"

/**
 * PWA manifest (Next.js file convention — served at /manifest.webmanifest).
 * Colours match the splash / dark navy brand background so the installed
 * app opens seamlessly from the home screen.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HISAB360",
    short_name: "HISAB360",
    description:
      "HISAB360 — Shamiti, Jahangir Trading and BL Ledger in one place. Your money, in balance.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1321",
    theme_color: "#0b1321",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  }
}
