# Arsitektur TJ PULSE 3D

Next.js App Router dan React menampilkan peta MapLibre, perencana perjalanan, dan linimasa. Perhitungan rute berjalan di peramban menggunakan data statis GTFS dan laporan aktif yang tersedia.

## Memperbarui dan memeriksa data

Jalankan dari direktori proyek. Pembuatan data menulis ulang `public/data/gtfs-corridors.json`. Folder default berisi berkas teks GTFS di `../file_gtfs`. Untuk sumber lain, tambahkan argumen `-- "C:\data\file_gtfs"` pada dua perintah GTFS. Pengujian memakai Node.js 25.7 dengan dukungan TypeScript bawaan. Verifikasi GTFS memakai Python 3.8+ tanpa paket tambahan.

```powershell
npm.cmd run build:gtfs
npm.cmd run verify:gtfs
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Build produksi memerlukan akses Google Fonts bila font belum tersedia dalam cache.

- `scripts/build-gtfs-data.mjs` memilih pola utama dari tujuan, terminal, dan jenis perjalanan. Beberapa perjalanan melingkar dipisahkan ketika tujuan berganti. Perubahan tujuan JAK.73-L03 memerlukan penanganan khusus di peron B00019P pada data saat ini. Periksa kembali jika data berubah.
- Setiap kunjungan menyimpan identitas perjalanan dan nomor urut, peron, halte induk, aturan naik-turun, dan posisi pada garis rute. Proyeksi mempertahankan urutan halte sekalipun bus melewati ruas yang sama lebih dari sekali.
- Generator menyertakan varian lengkap untuk menjangkau peron yang belum tercakup pola utama. Pada data saat ini ada 211 arah utama, 207 arah balik, dan 72 varian. Satu perjalanan GTFS dapat dipecah menjadi dua arah. Beberapa perjalanan dengan cakupan yang sama tidak disertakan.
- `scripts/verify-gtfs.py` membaca tabel sumber secara terpisah. Skrip memeriksa seluruh urutan kunjungan pada potongan terpilih dan kesamaan himpunan pasangan koridor-peron dari semua perjalanan dalam cakupan. Pemeriksaan ini tidak menguji kebenaran data operator di lapangan.

## Pencarian dan pengalihan

`src/lib/transitGraph.ts` menyaring hari layanan dari kalender menurut WIB. Halte menggunakan identitas induk GTFS dengan alias untuk 11 simpul utama. Setiap ruas terarah menyimpan kelanjutannya pada perjalanan yang sama. Peta dan daftar halte mengikuti pola terpilih.

`src/lib/tjTransitRouter.ts` menggunakan Dijkstra dengan antrean prioritas. Pencarian biasa mencoba hingga dua kali transit dan memperbolehkan tiga bila perlu. Alternatif pengalihan memperbolehkan hingga tiga kali transit. Waktu jalan kaki dihitung dengan kecepatan 75 meter per menit. Perpindahan bus menambah lima menit. Bobot preferensi layanan dan penalti gangguan memengaruhi pemilihan, terpisah dari estimasi durasi.

- Perpindahan antarhalte mengikuti arah koneksi di `transfers.txt` atau perkiraan jarak lurus hingga 280 meter. Garis putus-putus pada peta hanya menghubungkan kedua titik.
- Laporan aktif diperiksa terhadap ruas bus, termasuk ruas ekspres, dan lokasi asal serta tujuan. Untuk jalan kaki, pemeriksaan mencakup bahaya dan gangguan simpul. Radius pencocokan adalah 300 meter untuk gangguan biasa dan 450 meter untuk bahaya.
- Perencana membandingkan laporan yang dijumpai pada rute biasa dan alternatif. Laporan yang masih dijumpai tetap terlihat. Tes mencakup 110 pasangan berarah pada masing-masing contoh Selasa, Sabtu, dan Minggu.

## Posisi dan laporan

`busTelemetry.ts` menghitung informasi halte sesuai arah bus. `SpatialMap3D.tsx` menampilkan simulasi dan dapat menerima GPS penumpang. Alarm di `BusLiveDetailSheet.tsx` memeriksa sumber serta waktu pembacaan GPS.

`useThreadFeed.ts` menangani langganan dan umur laporan. `threadStore.ts` memisahkan kueri linimasa bertahap dan laporan aktif agar insiden lama tetap tersedia bagi perencana. Transaksi memperbarui komentar dan suara berdasarkan dokumen terkini. Uji lokal memeriksa logika penggabungan. Pengujian integrasi Firestore memerlukan lingkungan uji tersendiri.
