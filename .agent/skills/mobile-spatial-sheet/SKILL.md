---
name: mobile-spatial-sheet
description: Enforce mobile-first draggable bottom-sheet ergonomics, desktop floating left glass panel transformation, and map control dock clearance. Use whenever editing page layout, bottom-sheet, or map camera bounds.
---

# Mobile Spatial Bottom-Sheet & Control Dock Rules

1. **Mobile Snap States (`< md`):** 3 posisi (`peek: 16vh`, `half: 50vh` default, `full: 88vh`) yang dapat ditarik/diketuk via *drag handle bar*, sehingga paruh atas layar mobile selalu bersih menampilkan peta 3D.
2. **Desktop Transformation (`>= md`):** Berubah menjadi *Floating Left Glass Panel* (`md:fixed md:left-5 md:top-20 md:bottom-5 md:w-[440px] md:h-auto md:rounded-3xl`).
3. **Control Dock Clearance:** Posisikan `MapControls` vertikal di `fixed right-3.5 top-[25vh] -translate-y-1/2 md:top-auto md:bottom-6 md:translate-y-0 z-20` agar tidak pernah menimpa *bottom-sheet* atau *top bar*.
4. **Dynamic Camera Padding:** Setiap pemanggilan `map.fitBounds()` wajib menyertakan `padding.bottom` dinamis sesuai tinggi *bottom-sheet* aktif di layar mobile agar jalur rute/transit selalu tampil utuh di paruh atas peta.
5. **App Router URL Sync:** Bungkus seluruh komponen yang memakai `useSearchParams()` di dalam `<Suspense fallback="{null}">`.
