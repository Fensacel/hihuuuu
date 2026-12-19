import type { Metadata, Viewport } from "next";
import {
  Plus_Jakarta_Sans,
  JetBrains_Mono,
  Silkscreen,
  VT323,
} from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { AuthProvider } from "@/lib/authContext";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const silkscreen = Silkscreen({
  subsets: ["latin"],
  variable: "--font-pixel-title",
  display: "swap",
  weight: ["400", "700"],
});

const vt323 = VT323({
  subsets: ["latin"],
  variable: "--font-pixel-body",
  display: "swap",
  weight: ["400"],
});

export const metadata: Metadata = {
  applicationName: "tije",
  title: "tije · TJ PULSE 3D — Aplikasi TransJakarta, TJari Rute & Sahabat Tije",
  description:
    "Aplikasi komuter, petugas armada, dan command center TransJakarta: peta armada 3D 60fps, TJari Rute anti-kendala, dan Sahabat Tije real-time.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "tije",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0E3C8C",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} ${silkscreen.variable} ${vt323.variable}`}
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#F3F6FB] text-slate-900 overflow-hidden selection:bg-[#0E3C8C] selection:text-white"
      >
        <AuthProvider>
          {children}
          <PwaInstallPrompt />
        </AuthProvider>
      </body>
    </html>
  );
}
