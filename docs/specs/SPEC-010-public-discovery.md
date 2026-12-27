# SPEC-010 — Penemuan Kos Publik

**Status:** Verified
**Fase:** 2 — Penemuan kos publik
**Tanggal diperbarui:** 2026-12-27
**Sumber:** KOS-004–007, FR-02–04, API Outline, Data Model, mockup pencarian

## Tujuan

Pengunjung dapat menemukan dan membandingkan listing yang telah dipublikasikan tanpa harus login.

## Aktor dan alur utama

Pengunjung membuka daftar, mengisi kata kunci dan filter, meninjau hasil/pagination, membuka detail listing, atau menghapus filter. Loading, kosong, dan gagal memuat memiliki pesan dan tindakan yang jelas.

## Scope

### Termasuk
- Daftar publik, detail, kata kunci, filter harga/lokasi/fasilitas, sort yang didukung, pagination, empty/error/loading state, responsive UI, dan label waktu pembaruan jika datanya tersedia.
- Hanya listing status `approved` yang pemiliknya aktif (SPEC-100), atau data demo, yang boleh dibaca melalui endpoint publik.
- Harga dikirim dalam IDR dengan periode eksplisit per listing (`day`, `week`, atau `month`); filter rentang hanya membandingkan listing pada periode yang dipilih.
- Area dicari sebagai teks generik tanpa mengunci kota peluncuran; kata kunci cocok pada nama, area, dan nama fasilitas.
- Sort yang didukung: `newest` (default), `price_asc`, dan `price_desc`; tie-breaker selalu ID agar urutan stabil.
- Pagination memakai `page` (mulai 1) dan `limit` (default 12, minimum 1, maksimum 24).
- Fasilitas dapat digabung dengan semantik AND: listing harus memiliki seluruh fasilitas terpilih.
- Data demo hanya dibuat dengan perintah eksplisit pada environment development, disimpan dengan penanda `is_demo`, dan selalu ditampilkan sebagai contoh; tidak ada demo seed otomatis di production.
- API dan web memiliki Dockerfile terpisah; CI membangun keduanya pada pull request dan mem-publish image ke DockerHub hanya dari `main` atau tag `v*`. Username dibaca dari Actions variable dan PAT dari Actions secret.
- Docker Compose menyediakan service `db`, `api`, dan `web`; migration dijalankan eksplisit sebagai service profile `tools` sebelum API digunakan.

### Tidak termasuk
- Peta/rute, rekomendasi personal, chat, favorit tersimpan lintas perangkat, ulasan, dan pencarian berbayar.

## Aturan dan data

- Parameter filter divalidasi dan dikombinasikan secara konsisten; input pengguna tidak dirangkai menjadi SQL mentah.
- Harga dan periodenya ditampilkan secara eksplisit; nilai contoh tidak boleh dianggap data listing aktif.
- Pagination memiliki batas maksimum; sort hanya menerima daftar field/order yang diizinkan.
- Listing pending, rejected, archived, atau tidak memenuhi kebijakan publik tidak boleh bocor melalui list maupun detail publik.

## Kontrak API / integrasi

- Tautan ke `GET /properties`, `GET /properties/{propertyId}`, dan `GET /facilities` pada API Outline.
- `GET /properties?q=&area=&min_price=&max_price=&price_period=&facility_ids=&sort=&page=&limit=`; `facility_ids` boleh diulang dan hasil harus memenuhi semua ID.
- Respons daftar memiliki `data`, `pagination` (`page`, `limit`, `total`, `pages`); item memuat ID, nama, deskripsi ringkas, area, harga/currency/periode, ketersediaan, fasilitas, foto utama, updated time, dan `is_demo`.
- `GET /properties/{propertyId}` mengembalikan detail approved; non-approved dan ID tidak dikenal sama-sama menghasilkan `404`.
- `GET /facilities` hanya mengembalikan fasilitas yang dipakai listing approved.
- Parameter numerik invalid, halaman/limit di luar batas, periode/sort tak dikenal, atau facility ID invalid menghasilkan `422`.

## Acceptance criteria

- [x] Pengunjung anonim dapat melihat hanya listing approved dan membuka detail approved; pending/rejected/archived dan ID tidak dikenal tidak membocorkan keberadaan listing.
- [x] Pencarian kata kunci pada nama, area, dan fasilitas; filter area, periode/rentang harga, serta gabungan fasilitas memenuhi seluruh kriteria aktif.
- [x] Periode harga tampil eksplisit dan rentang harga tidak mencampur periode berbeda.
- [x] Parameter invalid ditolak `422`; batas pagination mencegah query tak terbatas.
- [x] Sort dan pagination deterministik, menghitung total berdasarkan filter aktif, serta mempertahankan query di UI.
- [x] Loading, empty, error, dan retry state dapat dipahami; jika API gagal, UI tidak menyamarkan kegagalan sebagai daftar kosong.
- [x] Listing demo memiliki penanda eksplisit di API/UI dan tidak otomatis dibuat atau disajikan sebagai listing nyata di production.
- [x] Layout dan kontrol dapat digunakan pada ponsel dan keyboard; gambar memiliki alt text, informasi penting tidak hanya dibedakan oleh warna, serta animasi menghormati reduced-motion.
- [x] Docker image API dan web berhasil dibangun; API menggunakan runtime `DATABASE_URL`/`PORT` dan web menggunakan runtime `API_UPSTREAM` tanpa rebuild.
- [x] Compose dapat menjalankan migration, database, API, dan web; port host dapat dioverride saat default port digunakan.
- [x] Workflow membangun tanpa publish pada pull request dan mem-publish image bertag dari `main`/tag rilis setelah Actions variable/secret DockerHub disetel.

## Rencana validasi

- Unit test builder/query filter; integration test dengan variasi status listing dan batas pagination.
- API contract test untuk parameter invalid dan detail non-publik; e2e pencarian → detail → reset filter.
- Uji viewport mobile/desktop, keyboard, label form, alt text, dan error state.

## Dependensi dan pertanyaan terbuka

- SPEC-000 dan model data listing.
- Keputusan bisnis kota peluncuran, daftar periode yang nantinya diizinkan, metode pencarian area formal, dan prioritas urutan masih terbuka; kontrak ini tidak mengunci jawabannya.
- Pilihan default periode filter adalah `month` untuk pengalaman awal; pengguna dapat memilih periode lain yang tersedia pada hasil.

## Amendment v1.3–1.4 — desain halaman awal

Diminta klien pada 2026-12-23. Tidak mengubah API, filter, atau aturan data.

- [x] Hero dan panel pencarian memakai desain awal pilihan klien (foto ruangan, judul "Cari ruang untuk tumbuh.", kolom pencarian bergaris), sedangkan daftar kos dan bagian di bawahnya memakai desain baru.
- [x] Kartu listing menampilkan harga dan jumlah kamar kosong; listing tanpa foto memakai ilustrasi dengan keterangan "Belum ada foto", baik di kartu maupun di dialog detail.
- [x] Penjelasan cara kerja dan ajakan untuk pemilik kos hanya menyebut fitur yang tersedia.
- [x] Header hanya berisi logo dan satu tombol: "Masuk" untuk pengunjung, atau ikon akun dengan menu untuk pengguna yang sudah masuk (v1.7–1.8). Logo dan tautan lompat tidak memindahkan owner/admin yang sedang menjelajah ke dashboard.
- [x] Teks minimal 13px, termasuk di ponsel; tidak ada overflow pada lebar 1366, 900, 390, dan 320px.

## Risiko dan batasan

- Jangan memasukkan mockup/data seed ke environment production.
- Geocoding dan jarak ke kampus tidak menjadi bagian spec ini.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft berdasarkan backlog dan API outline | Menunggu review |
| 1.0 | 2026-12-16 | Kriteria implementasi publik disepakati: query generik, periode per listing, filter AND, sort/pagination bounded, demo data eksplisit dev-only | Klien melalui permintaan implementasi SPEC-010 |
| 1.1 | 2026-12-16 | Menambahkan Docker runtime config untuk API dan web serta ketentuan image publish | Klien |
| 1.2 | 2026-12-17 | Semua acceptance criteria API, UI, container, dan aksesibilitas dasar diverifikasi | System analyst; workflow CI dikonfirmasi klien |
| 1.3 | 2026-12-23 | Desain ulang halaman awal, kartu listing, dan dialog detail. | Klien (permintaan); hasil diterima 2026-12-23 |
| 1.4 | 2026-12-23 | Hero dan panel pencarian kembali ke desain awal; ilustrasi listing tanpa foto juga tampil di dialog detail. | Klien (permintaan); hasil diterima 2026-12-23 |
| 1.5 | 2026-12-27 | Perapian tampilan ponsel dan penggantian kontrol bawaan browser di seluruh aplikasi, termasuk dashboard; alur dan API tidak berubah. | Klien (permintaan); hasil diterima 2026-12-27 |
| 1.6 | 2026-12-27 | Pop-up masuk dan daftar di beranda memakai tata letak berilustrasi yang sama dengan halaman masuk. | Klien (permintaan); hasil diterima 2026-12-27 |
| 1.7 | 2026-12-27 | Tombol nama dan dashboard di header beranda digabung menjadi satu ikon akun dengan menu; pop-up akun dihapus. | Klien (permintaan); hasil diterima 2026-12-27 |
| 1.8 | 2026-12-27 | Header untuk pengunjung yang belum masuk hanya berisi tombol Masuk. | Klien (permintaan); hasil diterima 2026-12-27 |
| 1.9 | 2026-12-27 | Aturan tayang, isi respons daftar, dan header disesuaikan dengan aplikasi; tanpa perubahan perilaku. | Penyelarasan dokumen |
| 1.10 | 2026-12-27 | Kartu dan dialog detail menampilkan rentang harga terendah sampai tertinggi bila tipe kamar berbeda harga. | Klien (permintaan); hasil menunggu review |
