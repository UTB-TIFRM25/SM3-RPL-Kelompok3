# SPEC-120 — Lokasi di Peta dan Pencarian Terdekat

**Status:** Implemented — menunggu tinjauan klien
**Fase:** 8a — Lokasi
**Pemilik kebutuhan:** Klien / Product Owner
**Tanggal diperbarui:** 2026-12-27
**Sumber:** KOS-014–015, FR-09, DEC-016–018

## Tujuan

Pemilik menandai lokasi kos di peta, dan pencari menemukan kos terdekat dari titik yang dipilihnya, misalnya kampus.

## Aktor dan alur utama

1. Pemilik membuka info kos, lalu mengetuk peta atau menggeser pin ke lokasi kos. Bila tersedia, ia dapat memakai lokasi saat ini. Nama area terisi otomatis dari pin.
2. Admin melihat titik tersebut saat meninjau listing.
3. Pada kolom Area, pencari mengetik nama area atau membuka peta. Di peta ia memilih titik atau memakai lokasi saat ini, lalu memilih jarak. Hasil menampilkan jarak dan dapat diurutkan dari yang terdekat.
4. Pencari membuka detail kos dan melihat lokasinya di peta: perkiraan bila belum masuk, titik persis bila sudah masuk.

## Scope

### Termasuk
- Titik lokasi pada listing, peta pada form pemilik, tinjauan admin, dan detail kos.
- Pencarian menurut titik dan jarak 1, 3, 5, atau 10 km, urutan terdekat, dan tampilan jarak.
- Tombol lokasi saat ini bila browser mengizinkan.

### Tidak termasuk
- Pencarian alamat jalan, daftar kampus siap pilih, rute atau waktu tempuh, peta berisi semua hasil pencarian, dan penyimpanan riwayat lokasi pencari.

## Aturan dan data

- `properties.latitude` dan `properties.longitude` disimpan sebagai angka desimal; keduanya terisi atau keduanya kosong.
- Area listing ditentukan server dari titik dan tidak dapat diketik; nilai `area` dari klien diabaikan. Bentuknya kelurahan, kecamatan, lalu kota atau kabupaten, sejauh datanya tersedia.
- Titik wajib sejak draft dibuat, dan titik yang sudah ada tidak dapat dikosongkan. Titik tetap diperiksa saat listing dikirim atau disetujui.
- Bila nama area gagal diambil, pemilik dapat mencoba lagi; draft baru atau pin yang dipindah belum dapat disimpan. Menyimpan isian lain tanpa memindahkan pin tidak memanggil layanan.
- Area listing lama tidak berubah sampai pinnya dipasang atau dipindahkan.
- Pencari memakai salah satu: nama area yang diketik atau titik di peta. Memilih titik menghapus nama area.
- Setelah 3 huruf, kolom Area menampilkan paling banyak 5 saran area di Indonesia. Memilih saran menandai titiknya, membuka peta, dan mencari dalam 3 km, dengan urutan terdekat. Teks yang tidak dipilih dari saran tetap dicari sebagai nama area.
- Titik saran adalah satu titik di area itu, bukan batas wilayahnya.
- Listing lama yang sudah tayang tanpa titik tetap tayang. Titiknya wajib diisi sebelum disetujui lagi. Listing tanpa titik tidak muncul saat filter jarak dipakai, dan halaman memberitahukannya. Detailnya menyebut bahwa pemilik belum memasang titik.
- Mengubah titik pada listing yang tayang memicu tinjau ulang, seperti info kos lainnya (DEC-005).
- **Lokasi perkiraan** adalah titik yang dibulatkan ke kelipatan 0,005 derajat, sehingga bergeser hingga sekitar 400 meter. Pengunjung anonim hanya menerima lokasi perkiraan.
- Titik persis hanya dikirim kepada akun aktif yang sudah masuk, sama seperti alamat lengkap.
- Jarak dan filter selalu dihitung dari lokasi perkiraan, juga untuk pengguna yang sudah masuk, agar titik persis tidak dapat ditebak dari hasil pencarian.
- Jarak adalah garis lurus dan ditampilkan sebagai perkiraan.
- Lokasi pencari dibulatkan ke 3 angka desimal (sekitar 100 meter) sebelum masuk ke URL atau API, dan tidak disimpan di database.
- Audit hanya mencatat nama field, bukan koordinatnya.
- Saat akun dihapus, titik diperlakukan seperti alamat pada listing arsip: tetap tersimpan dan tidak tampil di publik.

## Kontrak API / integrasi

- `GET /properties` menerima `lat`, `lng`, dan `radius_km` (1, 3, 5, atau 10), serta `sort=distance`. `radius_km` dan `sort=distance` memerlukan `lat` dan `lng`; selain itu `422`. Item memuat `distance_km` bila titik dikirim.
- `GET /properties/{id}` menambah `location` (`lat`, `lng`, `is_exact`) atau `null`.
- Payload dan respons `/owner/properties` serta respons admin memuat `latitude` dan `longitude`.
- `GET /owner/area?lat=&lng=` (pemilik aktif, 30 kali per menit) mengembalikan `area`; `422` bila titik tidak punya nama area di Indonesia, `503` bila layanan tidak tersedia.
- Nama area berasal dari Nominatim yang dipanggil server, paling cepat satu kali per detik untuk seluruh aplikasi, dengan cache. Alamat layanan dapat diganti lewat `NOMINATIM_URL`.
- `GET /areas?q=` (publik, 3–120 huruf, 120 kali per menit per alamat IP) mengembalikan `name`, `detail`, `lat`, dan `lng`; `503` bila layanan mati. Sumbernya Photon yang dipanggil server dengan cache. Alamatnya dapat diganti lewat `PHOTON_URL`.
- Peta memakai MapLibre GL JS dengan OpenFreeMap: tanpa kunci API dan tanpa biaya. Atribusi OpenStreetMap dan OpenFreeMap selalu terlihat. Alamat gaya peta disimpan di satu tempat agar mudah diganti.
- Kode peta dimuat hanya saat peta dibuka. Bila peta gagal dimuat, form dan pencarian area tetap dapat dipakai.
- Lokasi saat ini memakai Geolocation API browser, yang hanya tersedia pada HTTPS atau `localhost`. Larangan pada HTTP ditetapkan browser dan tidak dapat dibuka lewat variabel aplikasi. Tombol muncul otomatis bila `window.isSecureContext` benar, termasuk saat perangkat uji memakai pengaturan Chrome `chrome://flags/#unsafely-treat-insecure-origin-as-secure`.

## Acceptance criteria

- [x] Pemilik dapat menentukan dan mengubah titik dengan ketukan, geseran, atau keyboard; titik tersimpan dan terlihat lagi saat listing dibuka.
- [x] Listing tanpa titik tidak dapat dikirim atau disetujui; listing lama yang sedang tayang tidak hilang karena perubahan ini.
- [x] Filter jarak hanya menampilkan listing dalam radius, dapat digabung dengan filter lain, dan urutan terdekat benar.
- [x] Anonim tidak menerima titik persis dari API mana pun; pengguna yang masuk menerimanya pada detail; hasil pencarian tidak membocorkannya.
- [x] Admin melihat titik persis saat meninjau.
- [x] Tombol lokasi saat ini menjelaskan bila izin ditolak, dan tidak tampil bila browser tidak mendukungnya.
- [x] Bila peta gagal dimuat, pengguna melihat pesan dan fitur lain tetap berjalan.
- [x] Peta dan form dapat dipakai pada 1366, 900, 390, dan 320px serta dengan keyboard; axe tidak melaporkan pelanggaran.
- [x] Pemilik tidak dapat mengetik area; area terisi dari pin, berubah saat pin dipindah, dan nilai dari klien diabaikan API.
- [x] Kegagalan nama area dijelaskan, dapat dicoba lagi, dan tidak menghapus isian lain.
- [x] Pencarian area dan peta berada pada satu kolom, dan hanya satu yang berlaku.
- [x] Mengetik area menampilkan saran yang dapat dipilih dengan sentuhan, mouse, atau keyboard; pilihan langsung menandai peta. Pencarian teks tetap berjalan bila saran tidak tersedia.

## Rencana validasi

- Tes API: akses titik, pembulatan, radius, urutan, validasi, tinjau ulang, dan migration; hasil jarak diperiksa juga pada PostgreSQL.
- Tes UI dan E2E dengan gaya peta tiruan, agar tes tidak bergantung pada internet.
- Pemeriksaan manual dengan peta asli.

## Dependensi dan pertanyaan terbuka

- SPEC-010, 030, 050, dan 110 sudah `Verified`.
- Tidak ada pertanyaan yang menahan implementasi.

## Risiko dan batasan

- Server uji masih memakai HTTP, sehingga tombol lokasi saat ini belum muncul di sana. Memilih titik di peta tetap berjalan.
- Titik kos yang dipilih pemilik dikirim server ke Nominatim. Nominatim publik dapat menghentikan akses sewaktu-waktu; bila itu terjadi, listing baru tidak dapat dibuat sampai `NOMINATIM_URL` diganti.
- Teks yang diketik pencari dikirim server ke Photon tanpa alamat IP pencari. Photon gratis untuk pemakaian wajar dan tidak menjamin ketersediaan.
- Nama area mengikuti batas administratif, sehingga sebutan sehari-hari dapat berbeda. Contoh: Simpang Dago tercatat sebagai Lebak Gede, Coblong.
- Gambar peta diambil dari internet. OpenFreeMap didanai donasi dan tidak menjamin ketersediaan; penyedia peta dapat melihat alamat IP pengguna dan wilayah yang dibuka.
- Lokasi perkiraan mengurangi ketelitian filter 1 km.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-27 | Rancangan awal; dipisahkan dari SPEC-070. | Klien (rancangan, DEC-016); acceptance criteria menunggu tinjauan |
| 1.0 | 2026-12-27 | Aturan dan acceptance criteria disetujui; syarat tombol lokasi saat ini pada HTTP diperjelas. | Klien |
| 1.1 | 2026-12-27 | Area diambil otomatis dari pin dan tidak dapat diketik; peta pencarian disatukan dengan kolom Area. | Klien (DEC-017); hasil menunggu review |
| 1.2 | 2026-12-27 | Saran area saat mengetik; memilih saran menandai titik di peta. | Klien (DEC-018); hasil menunggu review |
