# TJ PULSE 3D

Aplikasi ini membantu penumpang TransJakarta memeriksa arah bus, halte yang dilewati, titik pindah, dan pilihan perjalanan saat ada laporan gangguan.

## Data perjalanan

- Data GTFS lokal yang dipakai mencakup 211 koridor, terdiri atas 31 BRT Utama, 18 Transjabodetabek, 64 Non-BRT, dan 98 Mikrotrans. Royaltrans, Rusun, dan Bus Wisata di luar cakupan.
- Ada 490 pola perjalanan terpilih dengan 7.723 peron. Satu koridor bisa memiliki pola pergi, pulang, dan varian dengan halte yang berbeda. Untuk 7R, 7T, 7U, dan 9ST, data terpilih tidak memiliki pola pulang terpisah.
- Arah pada papan tujuan dapat berbeda dari nama halte terakhir. Contohnya, pola reguler koridor 1 arah Kota berakhir di Kali Besar dalam data ini.
- Perencana memeriksa hari layanan menurut WIB. Jam dan selang kedatangan bersifat informatif. Pilihan perjalanan belum menjamin ada bus yang berangkat pada jam pencarian.

## Kriteria perjalanan

1. Detail arah, daftar halte, dan jalur di peta harus berasal dari pola yang sama. Penumpang hanya boleh naik dan turun sesuai aturan peron.
2. Setiap pergantian bus menampilkan lokasi turun dan naik. Jalan kaki di awal, saat transit antarhalte, dan di akhir masuk dalam estimasi. Koneksi di luar daftar transfer GTFS dibatasi 280 meter garis lurus. Penumpang perlu mengecek akses penyeberangan dan jalur pejalan kaki.
3. Perencana membandingkan jalur biasa dengan alternatif. Klaim gangguan terhindari memerlukan bukti bahwa perjalanan biasa melewati lokasi tersebut dan perjalanan terpilih tidak melewatinya. Laporan di asal atau tujuan tetap ditampilkan.
4. Saran memutar berasal dari laporan komunitas. Pengalihan resmi operator, penutupan jalan terkini, dan posisi armada operator memerlukan sumber operasional tersendiri.
5. Peta membedakan simulasi dari GPS perangkat penumpang. Alarm turun radius 450 meter hanya menggunakan GPS perangkat yang memenuhi syarat. Geometri di dekat Sekolah Katolik Abdi Siswa pada JAK.30 merupakan perkiraan.

## Komunitas

Linimasa memuat laporan bertahap dan tetap memantau insiden aktif. Umur laporan diperbarui per menit. Petugas mendapat konfirmasi setelah penyimpanan berhasil. Data contoh untuk pengujian dipisahkan dari laporan pengguna.
