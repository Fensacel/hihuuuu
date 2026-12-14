---
name: tj-monochrome-glass
description: Enforce 100% Pure Monochrome Liquid Glass design system for TJ PULSE 3D UI components, styling, badges, and layout tokens. Use whenever creating or editing UI components, CSS, or Tailwind classes.
---

# TJ PULSE 3D — Monochrome Liquid Glass Guardrail

1. **Zero Chromatic Colors:** Dilarang keras memakai warna kromatik Tailwind (`red`, `blue`, `green`, `yellow`, `amber`, `rose`, `emerald`, `cyan`, `indigo`, `purple`) atau hex berwarna. Hanya gunakan `zinc-50` hingga `zinc-950`, `black`, dan `white`.
2. **Typography:**
   - `Plus Jakarta Sans` (`font-sans`) untuk heading, teks UI, dan utas komunitas.
   - `JetBrains Mono` (`font-mono`) untuk kode koridor, kode lambung bus (`TJ-0412`), kecepatan (`km/jam`), jam, ETA, dan jarak.
3. **Liquid Glass Material Tokens:**
   - **Frosted White Glass (Sheet, Kartu, Drawer):** `bg-white/85 backdrop-blur-2xl border border-white/95 shadow-[0_8px_32px_rgba(0,0,0,0.06),inset_0_1px_1px_rgba(255,255,255,1)]`
   - **Obsidian Smoked Glass (Tab Aktif, Incident Banner, Primary CTA, Badge LIVE/HYPE):** `bg-zinc-950/92 text-white backdrop-blur-2xl border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.22)]`
4. **Status Encoding Tanpa Warna (Contrast & Motion):**
   - `Lancar` / `Kesan`: `bg-white text-zinc-800 border border-zinc-300` + titik abu-abu solid.
   - `Padat` / `Saran`: `bg-zinc-200 text-zinc-900 border border-zinc-400` + cincin ganda abu-abu gelap.
   - `Ada Kendala` / `Kritik` / `HYPE` / `LIVE GPS`: `bg-zinc-950 text-white` + titik putih berdenyut (`animate-ping`).
