# Architecture Specification — TJ PULSE 3D

## 1. Tech Stack
- **Framework:** Next.js App Router (TypeScript strict mode)
- **Styling:** Tailwind CSS v4 + Pure Monochrome Liquid Glass utilities
- **Spatial Engine:** MapLibre GL JS (OpenFreeMap Positron vector tiles + custom monochrome 3D white-clay styling)
- **Icons:** `lucide-react` + custom geometric SVG `TjPulseLogo`

## 2. Empat Mesin Inti (`src/lib/`)
1. **`geoPolyline.ts`:** Utilitas geometri Haversine, array jarak kumulatif, interpolasi jarak ke koordinat, validasi arah PP (`ensureOppositeDirections` via *dot product*), offset lajur kiri (`bearing - 90°` hanya jika bukan dual-track), geographic bearing *look-ahead* `18m` dengan kompensasi `Math.cos(latRad)`, dan *shortest-angle interpolation*.
2. **`liveGpsEngine.ts`:** Proyeksi *snap-to-polyline* dari koordinat GPS penumpang ke segmen koridor, kalkulator keterlambatan jadwal, deteksi armada tertahan (`< 5 km/jam`), dan geofencing alarm turun (`< 450m`).
3. **`hypeEngine.ts`:** Kalkulasi Hype Score deterministik tanpa `Date.now()`/`Math.random()` saat SSR, penentuan badge `HYPE · RAMAI` (`score >= 15` atau `echoCount >= 10` dalam 30 menit), serta pembaruan *Dual-Track Lifecycle*.
4. **`tjTransitRouter.ts`:** Graf intra-TransJakarta berbasis simpul `(hubId, corridorCode)` dengan algoritma Dijkstra (`maxTransfers = 2`, penalti transit `+5 mnt`, penalti insiden aktif `+60 mnt`, penalti padat `+10 mnt`), menghasilkan multi-leg itinerary lengkap dengan geometri polyline per leg untuk dirender di Peta 3D.

## 3. Zero-Thrashing State & Defensive Map Lifecycle
- Posisi frame-by-frame armada disimpan dalam `useRef` di `SpatialMap3D.tsx` dengan satu loop `requestAnimationFrame` (`dt <= 0.1s`). Sinkronisasi telemetri ke React state dibatasi tiap `500ms` khusus untuk `selectedBusId`.
- Seluruh mutasi MapLibre (`addSource`, `addLayer`, `setData`, `setPaintProperty`) dibungkus `if (!map || !map.isStyleLoaded()) return;` dalam blok `try/catch` serta pembersihan penuh pada unmount (`cancelAnimationFrame`, `clearWatch`, `map.remove()`).
- URL tab sync (`?tab=routes` / `?tab=feed`) menggunakan `useSearchParams()` di dalam `<Suspense fallback={null}>`.
