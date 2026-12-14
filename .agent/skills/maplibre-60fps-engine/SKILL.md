---
name: maplibre-60fps-engine
description: Enforce MapLibre GL JS 3D white-clay styling, 60fps distance-based polyline bus animation, PP left-hand traffic math, zoom LOD, and viewport culling. Use whenever editing map, geolocation, polyline, or vehicle animation code.
---

# MapLibre 60fps Spatial Engine Guardrail

1. **Defensive Lifecycle:** Bungkus seluruh `addSource`, `addLayer`, `setData`, dan `setPaintProperty` dengan `if (!map || !map.isStyleLoaded()) return;` dan jalankan setelah `map.on('load', ...)`. Lakukan cleanup penuh (`cancelAnimationFrame`, `clearWatch`, `map.remove()`) saat unmount.
2. **Zero React Thrashing (60fps):** Simpan koordinat frame-by-frame armada di dalam `useRef` (jangan update React state setiap frame; sinkronkan teks telemetri hanya setiap `500ms` khusus untuk `selectedBusId`). Batasi `deltaTime <= 0.1s`.
3. **PP Left-Hand Traffic (Indonesia):**
   - Validasi arah vektor `outboundCoordinates` vs `inboundCoordinates` dengan *dot product* (otomatis `.reverse()` jika searah).
   - Set `laneOffsetMeters = 0` jika geometri koridor sudah berupa dua garis terpisah (*dual-track*) agar tidak terjadi *double-offset*. Terapkan offset tegak lurus ke kiri (`bearing - 90°`, `6m`) hanya untuk *single centerline*.
   - Di ujung rute, balikkan arah armada (`outbound <-> inbound`, `distanceMeters = 0`) tanpa animasi *teleport* melintasi gedung.
4. **Precision Rotation & Anti-Clutter:**
   - Hitung geographic bearing dengan kompensasi `Math.cos(latRad)` menggunakan titik *look-ahead* `18m`.
   - Gunakan *shortest-angle interpolation*: `diff = ((target - current + 540) % 360) - 180` dan sinkronkan terhadap sudut peta (`bus.bearing - map.getBearing()`). Badge kode koridor wajib tetap tegak (`rotate(0deg)`).
   - Terapkan `MIN_HEADWAY_METERS = 500` untuk bus searah agar tidak saling menumpuk.
5. **LOD, Culling & Z-Index:**
   - Armada hanya dirender untuk koridor aktif, pada `zoom >= 13.8`, dan yang berada di dalam `map.getBounds()` (+10% margin).
   - Z-Index tegas: Garis Rute & Halte < Bus Normal (`z-10`) < Bus Terpilih + Selection Ring (`z-20`) < Pin Insiden & Marker Transit (`z-30`).
