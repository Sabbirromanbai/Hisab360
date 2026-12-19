import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "@workspace/ui/globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { LanguageProvider } from "@/components/language-provider"
import ToastProvider from "@/components/toast-provider"
import SyncProvider from "@/components/sync-provider"
import AppSplash from "@/components/app-splash"
import ConnectivityStatus from "@/components/connectivity-status"
import AiAssistant from "@/components/ai/ai-assistant"
import ServiceWorkerRegister from "@/components/service-worker-register"
import { cn } from "@workspace/ui/lib/utils";

export const metadata: Metadata = {
  title: "HISAB360",
  description:
    "HISAB360 — Shamiti, Jahangir Trading and BL Ledger in one place. Your money, in balance.",
  applicationName: "HISAB360",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HISAB360",
  },
}

export const viewport: Viewport = {
  // Required for env(safe-area-inset-bottom) on the mobile bottom nav.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f5fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1321" },
  ],
}

const geist = Geist({subsets:['latin'],variable:'--font-sans'})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", geist.variable)}
    >
      <body>
        <ThemeProvider>
          <LanguageProvider>
            <ToastProvider>
              <SyncProvider>
                {children}
                <ConnectivityStatus />
                <AiAssistant />
              </SyncProvider>
              <AppSplash />
              <ServiceWorkerRegister />
            </ToastProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
