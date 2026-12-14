# Product Requirements Document (PRD) — TJ PULSE 3D

## 1. Ringkasan Produk
**TJ PULSE 3D** adalah pusat informasi operasional, pelacakan armada 3D real-time, perencana rute transit memutar (*incident-aware*), dan linimasa komunitas real-time yang dirancang **100% khusus untuk ekosistem TransJakarta (TJ)**.

## 2. Cakupan Operasional (100% TransJakarta)
- **Strict TJ-Only Scope:** Tidak memuat KRL, MRT, LRT, atau integrasi rel eksternal.
- **Area Fokus:** Poros Pusat–Selatan & Penyangga Jakarta yang terdiri dari 6 koridor terhubung:
  - **Koridor 1** (`BRT Utama`): Blok M – Kota via Sudirman – Thamrin – Monas
  - **Koridor 6A** (`BRT Utama`): Ragunan – Balai Kota via Kuningan / HR Rasuna Said
  - **Koridor 6B** (`BRT Utama`): Ragunan – Balai Kota via Semanggi – Sudirman
  - **Koridor 9** (`BRT Utama`): Pinang Ranti – Pluit via Cawang – Pancoran – Gatot Subroto
  - **Koridor 13** (`BRT Utama`): CBD Ciledug – Tegal Mampang (Jalur Layang)
  - **Rute B25** (`Transjabodetabek`): Bekasi – Dukuh Atas via Tol Becakayu
- **Simpul Integrasi BRT:** `HUB_BLOK_M`, `HUB_CSW`, `HUB_SEMANGGI`, `HUB_KARET`, `HUB_DUKUH_ATAS`, `HUB_TEGAL_MAMPANG`, `HUB_KUNINGAN`, `HUB_BALAI_KOTA`, `HUB_CAWANG`, `HUB_PANCORAN`.

## 3. Fitur Utama
1. **Peta 3D White-Clay & 60fps Fleet Engine:** Visualisasi peta monokrom 3D dengan pergerakan armada PP lajur kiri Indonesia, Zoom LOD (`>= 13.8`), viewport culling, dan pin insiden radar.
2. **Live Bus Telemetry & Crowdsourced GPS:** Detail armada 3 kolom, mode *"Saya di Armada Ini"* (`watchPosition` + snap-to-polyline + Demo GPS & Simulasi Tertahan), serta geofencing alarm turun radius `< 450m`.
3. **Linimasa Komunitas Ala Threads + Hype Engine:** Skor velocity deterministik untuk eskalasi otomatis `HYPE · RAMAI` ke *Collapsible Obsidian Incident Banner*, balasan berjenjang, serta *Dual-Track Lifecycle* (voting insiden *Masih Terjadi* vs *Sudah Lancar* & tindak lanjut aspirasi).
4. **Incident-Aware Intra-TJ Multi-Hop Dijkstra Router:** Perencana rute transit memutar (`maxTransfers = 2`) yang secara reaktif menghindari ruas/halte dengan insiden aktif (`+60 mnt` penalti) dan langsung pulih saat insiden dinyatakan *Sudah Lancar*.
