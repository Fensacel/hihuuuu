---
name: tj-routing-and-hype
description: Enforce 100% TransJakarta-only scope, Threads-style Hype Engine scoring, Dual-Track Lifecycle, and Incident-Aware Intra-TJ Multi-Hop Dijkstra routing. Use whenever editing mock data, feed logic, or transit routing.
---

# TransJakarta Domain, Hype Engine & Detour Routing

1. **Strict 100% TransJakarta Scope:** Dilarang keras menambahkan KRL, MRT, LRT, atau API eksternal rel. Fokus penuh pada 6 koridor TJ terhubung (`1`, `6A`, `6B`, `9`, `13`, `B25`) melalui simpul halte BRT bersama: `HUB_BLOK_M`, `HUB_CSW`, `HUB_SEMANGGI`, `HUB_KARET`, `HUB_DUKUH_ATAS`, `HUB_TEGAL_MAMPANG`, `HUB_KUNINGAN`, `HUB_BALAI_KOTA`, `HUB_CAWANG`, `HUB_PANCORAN`.
2. **Hype Score Deterministik (Anti-Hydration Error):**
   - Rumus: `((echoCount * 3) + (stillHappeningCount * 2.5) + (comments.length * 2) + upvotesCount) / Math.pow((minutesAgo / 60) + 0.5, 1.5)`.
   - Jangan gunakan `new Date()` atau `Math.random()` saat initial SSR render.
   - Skor `>= 15` (atau `echoCount >= 10` dalam 30 menit) otomatis menyandang badge `HYPE · RAMAI` dan tereskalasi ke *Collapsible Obsidian Incident Banner*.
3. **Dual-Track Lifecycle:**
   - *Track A (`incident`):* Voting *"Masih Terjadi"* vs *"Sudah Lancar"*. Jika `clearedCount > stillHappeningCount`, status berubah menjadi `resolved`, pin insiden hilang, dan router transit langsung menghitung ulang rute secara reaktif.
   - *Track B (`critique`, `suggestion`, `appreciation`):* Status tindak lanjut (`Menunggu Respons` -> `Ramai Didukung` [otomatis saat `upvotesCount >= 25`] -> `Ditindaklanjuti` -> `Selesai`).
4. **Incident-Aware Intra-TJ Dijkstra:**
   - Node `(hubId, corridorCode)`, penalti transit `+5 mnt` (`maxTransfers = 2`), penalti insiden aktif `+60 mnt` (padat `+10 mnt`).
   - Transit di halte BRT integrasi tetap `Rp3.500 (1x Tap Integrasi BRT)`.
