# KRL Jabodetabek di TJari Rute

Pilih **KRL** atau **TJ + KRL**, kemudian pilih stasiun asal dan tujuan.
Setiap tahap perjalanan kereta memiliki papan keberangkatan dalam WIB.
**Ikuti KA · 3D** memilih kereta yang masih dalam perjalanan di segmen itu,
atau keberangkatan berikutnya. Ketuk salah satu jam untuk memilih KA tertentu.
Kamera mengikuti delapan gerbong sepanjang segmen yang dipilih. Geser peta
untuk melepas kamera dan tekan tombol bidik untuk mengikuti lagi. **15×**
memutar perjalanan dari awal dengan waktu dipercepat. **WIB** mengembalikan
posisi ke jam server. Tombol nama stasiun menampilkan peron secara terpisah.

Posisi adalah simulasi berdasarkan jadwal, tanpa GPS kereta. Pada setiap
segmen, rangkaian berakselerasi, melaju dan mengerem. Waktu di stasiun
antara adalah waktu keberangkatan. Simulasi memperkirakan kereta berhenti
selama 20% dari selang jadwal sebelumnya, maksimal 25 detik. Pintu terbuka
saat berhenti dan menutup sebelum kereta bergerak. Di tujuan segmen,
kereta berhenti pada waktu terakhir yang tercantum, termasuk jika kereta
sebenarnya masih melanjutkan perjalanan. Bentuk peron dan sisi pintu
bersifat ilustratif.

## Asal waktu keberangkatan

Papan memanggil `GET /api/krl?stops=MRI,TEB` tiap 30 detik selama tab
terlihat. Parameter memuat semua kode stasiun dalam satu perjalanan
berurutan, termasuk pemberhentian antara asal dan tujuan. Server Next.js
diperlukan untuk menjalankan endpoint ini. Daftar `running` memuat kereta
yang sudah berangkat dan belum mencapai akhir segmen. Mode WIB memeriksa
ulang nomor KA yang dipilih tiap 30 detik saat tab aktif.

- **Jadwal online** memakai [Commute Data API dari ShioriLabs](https://data.commute.shiorilabs.id/docs)
  tanpa kunci API. Server mengambil papan setiap stasiun dalam satu segmen,
  maksimal lima sekaligus per permintaan. Hasil dibagikan hingga dua menit
  dan dibuang saat hari berganti di Jakarta. Jam di tombol menunjukkan
  pemeriksaan aplikasi. Jam di bawah daftar menunjukkan pengambilan data
  dari penyedia. Keduanya tidak mengukur waktu kereta melewati stasiun.
  Nomor KA, lin, tujuan akhir dan jam tiba di terminal harus cocok.
  Untuk stasiun antara, waktu yang tersedia adalah jam keberangkatan.
  Layanan harian dapat muncul untuk besok. Kode THI dan GRG diterjemahkan
  ke TTI dan GGL. Jika data valid tetapi tidak ada kereta yang cocok,
  aplikasi tidak mengisi daftar dengan jadwal lama.
- **Cadangan** memakai [salinan perjalanan harian](../public/krl-commute.json)
  dari Commute berlisensi [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  Aplikasi membatasi cadangan ini hingga 30 hari setelah pengambilan.
  Batas tersebut adalah kebijakan aplikasi. Jadwal dapat berubah lebih cepat.
- **Jadwal statis** terakhir berasal dari [Open-KRL](https://github.com/open-krl/pipeline).
  Data bawaan berisi 1.125 perjalanan hari kerja dengan kalender 17 September
  hingga 31 Desember 2026. Waktu setelah tengah malam mengikuti tanggal
  layanan kereta. Tanggal keberangkatan berikutnya muncul jika berbeda dari hari ini.
- **Jadwal KCI** memakai papan stasiun dari `https://kci.id/api/krl/schedules`
  jika Commute gagal dan nomor KA serta waktu asal dan tujuan cocok dengan pola lokal.
  Respons ini tidak membuktikan posisi atau keterlambatan aktual.
- **Prediksi langsung** membutuhkan sumber GTFS Realtime TripUpdates berizin.
  Atur `KRL_TRIP_UPDATES_URL` di lingkungan server ke endpoint HTTPS yang
  mengembalikan JSON dengan nama kolom protobuf dalam camelCase. Diperlukan
  `header.timestamp` dalam detik Unix, `entity[].tripUpdate.trip.tripId` yang
  cocok dengan nomor KA di jadwal aktif, `startDate` berformat YYYYMMDD dan waktu atau selisih
  waktu keberangkatan dalam detik. Data lebih lama dari 120 detik diabaikan.
  Gunakan `stopId` untuk pembaruan per stasiun. Nomor urut diabaikan untuk
  hasil Commute yang hanya mencakup sebagian perjalanan.
  Pembatalan dan pemberhentian yang dilewati diperiksa untuk tanggal terkait.
  Tanpa sumber aktif, aplikasi menampilkan jadwal yang tersedia beserta asalnya.

Pencarian lintasan menggunakan pola jaringan. Jam pada papan membantu
memeriksa sambungan. Perkiraan durasi di ringkasan rute belum memasukkan waktu
tunggu. Cek C-Access untuk perubahan layanan dan informasi peron.

## Pembaruan data

Jalankan `node scripts/sync-commute.mjs` dengan Node 22.18+ untuk memperbarui
cadangan harian sebelum membangun aplikasi. Jalankan `node scripts/check-krl.mjs`
setelah build produksi untuk menguji API server lokal dengan data Commute
asli pada 14 arah. Pengujian ini memerlukan jaringan dan gagal bila hanya
cadangan yang tersedia. Simulasi gangguan dan pembatalan ada di `npm test`.

Jalankan `python scripts/build-krl.py` dengan Python 3.10 atau lebih baru,
atau `python scripts/build-krl.py feed.zip tracks.json` untuk berkas lokal.
Periksa kalender di `src/data/krl-timetable.json`, hasil uji `npm test`, dan
bangun ulang aplikasi. Jika nama layanan atau pola berubah, sesuaikan pemilih
layanan dan pasangan terminal di skrip sebelum merilis data.

Geometri [OpenStreetMap](https://www.openstreetmap.org/copyright) diolah
dari [mini-jabodetabek](https://github.com/stndaru/mini-jabodetabek).
Setiap stasiun diproyeksikan ke segmen terdekat dan urutan kedua arah
diperiksa secara terpisah. Garis mewakili lintasan koridor. Akses gedung,
wesel, dan rel kiri atau kanan tiap stasiun tidak dibedakan. Atribusi lengkap
tersedia di [krl-sources.txt](../public/krl-sources.txt).
