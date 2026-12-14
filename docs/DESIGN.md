# Design System Specification — TJ PULSE 3D

## 1. Filosofi Visual: 100% Pure Monochrome Liquid Glass
Seluruh antarmuka menggunakan palet **murni monokrom** (`zinc-50` hingga `zinc-950`, `#000000`, `#FFFFFF`). Tidak ada warna kromatik Tailwind maupun hex berwarna di seluruh komponen UI, peta, marker bus, maupun badge status.

## 2. Tipografi
- **UI & Utas Komunitas:** `Plus Jakarta Sans` (`--font-sans`)
- **Telemetri & Identitas Armada:** `JetBrains Mono` (`--font-mono`) untuk kode koridor (`1`, `6A`, `B25`), kode lambung (`TJ-0412`), kecepatan (`km/jam`), waktu, ETA, dan jarak.

## 3. Material Tokens
- **Frosted White Glass (`.glass-surface`):**
  `bg-white/85 backdrop-blur-2xl border border-white/95 shadow-[0_8px_32px_rgba(0,0,0,0.06),inset_0_1px_1px_rgba(255,255,255,1)]`
- **Obsidian Smoked Glass (`.glass-obsidian`):**
  `bg-zinc-950/92 text-white backdrop-blur-2xl border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.22)]`

## 4. Status Encoding Tanpa Warna (Kontras & Gerak)
| Status / Kategori | Token Visual | Indikator Gerak / Bentuk |
| :--- | :--- | :--- |
| `Lancar` / `Kesan` | `bg-white text-zinc-800 border border-zinc-300` | Titik abu-abu solid (`bg-zinc-500`) |
| `Padat` / `Saran` | `bg-zinc-200 text-zinc-900 border border-zinc-400` | Cincin ganda abu-abu gelap |
| `Ada Kendala` / `Kritik` / `HYPE` / `LIVE GPS` | `bg-zinc-950 text-white` | Titik putih berdenyut (`animate-ping`) |

## 5. Ergonomi Spasial Responsif
- **Mobile (`< md`):** Draggable Bottom-Sheet 3 *snap states* (`peek: 16vh`, `half: 50vh`, `full: 88vh`). `MapControls` di `fixed right-3.5 top-[25vh] -translate-y-1/2 z-20`.
- **Desktop (`>= md`):** Floating Left Glass Panel (`md:fixed md:left-5 md:top-20 md:bottom-5 md:w-[440px] md:rounded-3xl`). `MapControls` di `md:top-auto md:bottom-6 md:translate-y-0`.
