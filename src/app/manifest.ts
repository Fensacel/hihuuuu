import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "tije · TJ PULSE 3D — TransJakarta",
    short_name: "tije",
    description:
      "Aplikasi TransJakarta 3D: Pantau armada real-time, TJari Rute anti-kendala di 211 koridor, dan linimasa Sahabat Tije.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#0E3C8C",
    theme_color: "#0E3C8C",
    lang: "id",
    categories: ["navigation", "travel", "utilities"],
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
    shortcuts: [
      {
        name: "TJari Rute & Peta 3D",
        short_name: "TJari Rute",
        description: "Cari rute tercepat & jalur memutar anti-kendala TransJakarta",
        url: "/?tab=routes",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Sahabat Tije",
        short_name: "Sahabat Tije",
        description: "Pantau & laporkan kabar lapangan TransJakarta real-time",
        url: "/?tab=feed",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Akun & Notifikasi",
        short_name: "Akun",
        description: "Kelola profil Google & koridor pantauan notifikasi",
        url: "/profile",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
