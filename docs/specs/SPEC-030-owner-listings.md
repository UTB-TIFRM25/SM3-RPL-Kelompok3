# SPEC-030 — Pengelolaan Listing Pemilik

**Status:** Verified
**Fase:** 4 — Pengelolaan listing pemilik
**Tanggal diperbarui:** 2026-12-23
**Sumber:** KOS-008–011, KOS-020 (sebagian), Data Model, API Outline

## Keputusan klien untuk draft versi 0.2 sampai 0.7

- Satu listing mewakili satu properti dan memiliki beberapa tipe kamar; inventaris dicatat per kamar fisik.
- Harga disimpan per tipe kamar; satu periode harga (`day`, `week`, atau `month`) berlaku untuk seluruh tipe kamar dalam properti.
- Sorting harga wajib menyertakan `price_period`; harga dari periode berbeda tidak dibandingkan langsung atau dikonversi.
- Properti legacy tanpa baris kamar agregat mendapat tipe `Legacy` dengan harga lama dan tanpa unit buatan; unit tersedia tetap nol sampai owner menambahkan inventaris.
- Foto legacy yang tersimpan sebagai URL eksternal tidak diambil otomatis ke B2 dan tidak dikirim oleh API baru; metadata URL lama dipertahankan dan owner diminta mengunggah ulang.
- Alamat lengkap hanya dapat dilihat oleh akun aktif yang sudah login pada endpoint detail; daftar hanya menampilkan area dan response personal memakai `Cache-Control: private, no-store`.
- Edit konten, harga, foto, dan tipe kamar pada listing approved memerlukan review ulang; selama menunggu review, listing tidak tampil publik. Approval dan penayangan kembali setelah approval berada pada SPEC-050. Perubahan inventaris unit tidak memicu review ulang.
- Foto disimpan di bucket privat Backblaze B2; foto draft/pending tetap privat dan foto listing approved dapat dibaca lewat URL sementara tanpa mengekspos credential.
- Batas upload per foto 10 MB, maksimal 10 foto per listing; format JPEG, PNG, WebP.
- Audit event menyimpan aktor, listing, aksi, waktu, dan nama field yang berubah; tidak menyimpan nilai lama/baru atau rahasia.
- Data jumlah kamar agregat lama dimigrasikan tanpa menganggap unit yang tidak tersedia sebagai occupied: unit tersebut berstatus sementara `needs_reconciliation` sampai owner memperbarui inventaris.
- Kamar yang tidak lagi dipakai diberi status `retired`; row dan audit tetap ada tetapi tidak dihitung pada ketersediaan.
- Migrasi memakai label deterministik sementara, menyalin harga/periode properti lama ke tipe kamar hasil impor, mempertahankan jumlah tersedia, dan menandai unit lain `needs_reconciliation`.
- Sebelum submit review wajib ada nama, deskripsi, area, minimal satu tipe kamar dengan harga, dan minimal satu unit aktif yang sudah direkonsiliasi (`available`, `occupied`, atau `maintenance`), ditambah minimal satu fasilitas (v1.0) dan nomor WhatsApp (SPEC-080). Alamat lengkap dan foto opsional.
- Masa retensi audit event belum ditetapkan; data tidak dihapus otomatis.

## Tujuan

Pemilik dapat mengelola informasi listing miliknya, mengunggah foto yang aman, dan menjaga informasi kamar/ketersediaan tetap konsisten.

## Aktor dan alur utama

Pemilik terautentikasi melihat listing sendiri, membuat draft, menyimpan perubahan, mengelola foto/kamar, melihat status, dan mengirim listing untuk moderasi. Kesalahan validasi menjaga input yang sudah dimasukkan.

## Scope

### Termasuk
- Dashboard pemilik; create/update/arsip sesuai kebijakan; validasi field wajib; foto; kamar dan ketersediaan; status listing; submit review; waktu update.
- Authorization server-side berdasarkan ownership dan pencatatan perubahan penting.
- CLI seeder development-only untuk membuat akun `seeker` atau `owner` aktif secara manual; akun admin tetap dibuat melalui `bootstrap_admin`; tidak berjalan saat API startup.

### Tidak termasuk
- Dashboard analitik bisnis, bulk import, billing, kontrak sewa, dan manajemen properti multi-cabang kompleks.

## Aturan dan data

- Hanya pemilik listing yang aktif dapat mengubah listing/foto/kamar. Admin mengubah status lewat moderasi (SPEC-050) dan mengarsipkan listing saat menghapus akun (SPEC-110).
- Satu properti memiliki satu periode harga `day|week|month`; setiap tipe kamar memiliki harga non-negatif sendiri.
- Setiap kamar fisik terhubung ke satu tipe, memiliki label unik dalam properti, dan status `available`, `occupied`, `maintenance`, `needs_reconciliation` (sementara hasil migrasi), atau `retired`.
- Jumlah tersedia untuk API publik dihitung dari status `available`; `needs_reconciliation` tidak dianggap tersedia dan `retired` dikecualikan dari jumlah total.
- Perubahan konten, harga, foto, atau tipe pada listing approved memindahkan listing ke `pending_review` dan menyembunyikannya dari API publik sampai disetujui lagi. Perubahan inventaris unit memperbarui ketersediaan tanpa mengubah status publikasi.
- Upload maksimum 10 MB per foto dan 10 foto per listing; hanya JPEG, PNG, WebP dengan validasi MIME dan konten, bukan ekstensi saja.
- File disimpan pada bucket privat Backblaze B2, bukan di web root/filesystem ephemeral; foto draft/pending tidak dapat dibaca publik dan foto listing approved memperoleh akses baca publik terbatas tanpa mengekspos credential.
- Alamat lengkap tidak boleh dikirim ke request anonim atau akun nonaktif; hanya akun berstatus `active` yang mendapatkannya. Detail personal tidak boleh disimpan pada shared cache.
- Audit event mencatat aktor, resource, aksi, timestamp, dan nama field yang berubah; tidak menyimpan nilai lama/baru atau rahasia.
- Sebelum submit review wajib ada nama, deskripsi, area, minimal satu tipe kamar dengan harga, dan minimal satu unit aktif berstatus `available`, `occupied`, atau `maintenance`, minimal satu fasilitas, dan nomor WhatsApp; alamat lengkap dan foto opsional.

## Kontrak API / integrasi

- Tautan ke endpoint `/owner/properties`, photos, rooms, dan `submit-review` pada API Outline.
- Storage memakai adapter/provider yang dipilih; jangan mengekspos credential storage ke browser.

## Acceptance criteria

- [x] Dashboard hanya menampilkan listing milik owner aktif dan status/transisi listing terbaca.
- [x] Create/update memvalidasi nama, deskripsi, area, tipe kamar, dan harga; submit review ditolak bila belum ada minimal satu tipe kamar dengan harga atau satu unit berstatus `available`, `occupied`, atau `maintenance`. Alamat dan foto boleh kosong; error mempertahankan input yang dapat diperbaiki.
- [x] Owner A tidak dapat membaca atau mengubah listing, foto, tipe kamar, atau kamar milik Owner B melalui endpoint langsung.
- [x] Inventaris mewakili kamar fisik; jumlah publik menghitung status `available`, tidak menghitung `needs_reconciliation` sebagai tersedia, dan mengecualikan `retired` dari jumlah total.
- [x] Migration memakai label deterministik sementara, menyalin harga lama ke tipe kamar hasil impor, mempertahankan jumlah tersedia, dan menandai sisa unit `needs_reconciliation`; untuk property tanpa baris kamar dibuat tipe `Legacy` dengan harga lama dan nol unit. Tidak ada inventaris yang dikarang.
- [x] Harga tipe berbeda dengan satu periode per properti; kartu menampilkan nominal tipe termurah, filter/sort memakai nominal tipe yang cocok dan periode yang sama, serta satu listing tidak terduplikasi.
- [x] Sorting harga (`price_asc`/`price_desc`) wajib menerima `price_period`; request tanpa periode ditolak dan nominal dari periode berbeda tidak dibandingkan atau dinormalisasi.
- [x] Respons daftar hanya mengungkap area; respons detail anonim/nonaktif tidak mengungkap alamat lengkap; akun `active` terautentikasi dapat melihatnya pada detail dengan `Cache-Control: private, no-store`.
- [x] Upload menerima hanya JPEG/PNG/WebP valid, maksimal 10 MB per foto dan 10 foto per listing; mismatch MIME/konten, file invalid, dan storage failure ditolak tanpa meninggalkan aset publik.
- [x] Foto draft/pending tidak dapat diakses publik; foto listing approved dapat ditampilkan publik melalui URL baca sementara dari bucket privat B2 tanpa membocorkan credential.
- [x] URL foto legacy dipertahankan sebagai metadata migrasi tetapi tidak disajikan oleh API publik; owner dapat mengetahui bahwa foto perlu diunggah ulang ke B2.
- [x] Edit konten/harga/foto/tipe pada listing approved memindahkan status ke `pending_review` dan menyembunyikan listing dari publik; perubahan status/pensiun kamar tidak memicu review dan memperbarui waktu ketersediaan.
- [x] Submit review mengubah status sesuai alur dan listing pending tidak masuk daftar publik.
- [x] Perubahan sensitif membuat audit event dengan aktor, listing, aksi, timestamp, dan nama field; event tidak memuat nilai lama/baru atau rahasia.
- [x] CLI seeder mendukung role `seeker` dan `owner` melalui argumen role, hanya berjalan saat `KOSTARA_ENV=development` dan database lokal, menerima nama/email sebagai argumen, meminta password dan konfirmasi secara tersembunyi, membuat akun berstatus `active`, serta menolak email duplikat. Seeder tidak dijalankan otomatis; akun admin tetap menggunakan `bootstrap_admin`.

## Rencana validasi

- Unit/domain test validasi listing dan kamar; API integration test ownership dan transisi status.
- Upload tests untuk MIME/extension mismatch, ukuran batas, file invalid, dan storage failure.
- E2E create draft → edit → upload → submit review; test tidak kehilangan input pada error.

## Dependensi dan pertanyaan terbuka

- SPEC-000 dan SPEC-020.
- Approval dan penayangan kembali setelah moderator menyetujui berada pada SPEC-050; SPEC-030 hanya bertanggung jawab membuat perubahan konten approved berstatus `pending_review` dan tidak publik.
- Verifikasi kode memakai mock provider/client. Pada deployment uji 2026-12-23, upload dan hapus satu foto PNG berhasil; pembacaan lewat URL sementara belum diuji live karena belum ada listing pemilik yang approved.

## Amendment v1.0 — fasilitas listing

Disetujui klien pada 2026-12-23 (DEC-011).

- [x] Katalog fasilitas berupa daftar tetap yang diisi migration `0006_facility_catalog`: Wi-Fi, Parkir, Furnished, Kamar mandi dalam, AC, Dapur bersama, Laundry, Air panas, CCTV, dan Akses 24 jam. Nama yang sudah ada tidak digandakan.
- [x] Pemilik aktif dapat membaca seluruh katalog dan memilih fasilitas saat membuat atau mengubah listing; ID yang tidak dikenal ditolak.
- [x] Listing tanpa fasilitas dapat disimpan sebagai draft, tetapi tidak dapat dikirim untuk ditinjau. Listing pending/approved tidak dapat dikosongkan fasilitasnya. Foto tetap opsional.
- [x] Perubahan fasilitas pada listing approved memicu review ulang dan tercatat sebagai `facilities` pada audit event; menyimpan pilihan yang sama tidak memicu review.
- [x] Form menampilkan loading, error dengan coba lagi, dan mempertahankan pilihan saat penyimpanan gagal.

## Risiko dan batasan

- Listing pemilik yang dibuat sebelum amendment v1.0 belum memiliki fasilitas; pemilik perlu memilihnya sebelum mengirim ulang untuk ditinjau.
- Jangan menerima ekstensi saja sebagai validasi file; pertimbangkan malware scanning jika threat model/provider menuntutnya.
- Ketersediaan stale harus menunjukkan waktu pembaruan dan tidak menjanjikan reservasi.
- Migrasi `0004_owner_listings` tidak dapat di-downgrade dengan aman karena bentuk data fisik dan audit tidak dapat direkonstruksi tanpa kehilangan informasi; pemulihan memerlukan backup atau migrasi forward.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft berdasarkan backlog, data model, dan API outline | Menunggu review |
| 0.2 | 2026-12-17 | Draft keputusan klien awal: listing per properti dengan tipe dan kamar individual, harga per tipe, visibilitas alamat/foto, re-review, B2, batas upload, audit metadata, dan migrasi agregat | Klien; kemudian disempurnakan v0.3 |
| 0.3 | 2026-12-17 | Menetapkan periode harga per properti, perubahan inventaris tanpa re-review, status retired, data wajib, backfill, sorting dengan periode eksplisit, fallback tipe Legacy tanpa unit, alamat detail-only, dan foto melalui URL sementara privat | Klien menyetujui scope dan acceptance criteria |
| 0.4 | 2026-12-17 | Memperjelas penanganan foto legacy: URL eksternal tetap sebagai metadata, tidak diambil otomatis atau disajikan oleh API baru, dan owner mengunggah ulang ke B2 | Klien |
| 0.5 | 2026-12-23 | Memindahkan approval dan penayangan kembali setelah approval ke SPEC-040; SPEC-030 berakhir pada pending + hidden setelah perubahan konten. Menerima mock B2 sebagai bukti kontrak implementasi, dengan live B2 dicatat sebagai risiko deployment. | Klien |
| 0.6 | 2026-12-23 | Menambahkan CLI seeder owner aktif yang dijalankan manual hanya untuk development dan database lokal; nama/email lewat argumen dan password diminta secara tersembunyi. | Klien |
| 0.7 | 2026-12-23 | Memperluas seeder development-only untuk role `seeker` dan `owner`, keduanya berstatus active; role admin tetap menggunakan `bootstrap_admin`. | Klien |
| 0.8 | 2026-12-23 | Review seeder dan validasi selesai; seluruh acceptance criteria terpenuhi dan SPEC-030 ditandai Verified. | Analyst/QA |
| 0.9 | 2026-12-23 | Penyelarasan dokumen tanpa perubahan perilaku: rujukan moderasi dan retensi audit diperbarui ke SPEC-050 sesuai penomoran DEC-009 (baris 0.5 memakai nomor lama), serta celah fasilitas dan hasil uji upload live dicatat. | Penyelarasan dokumen |
| 1.0 | 2026-12-23 | Menambahkan input fasilitas dari katalog tetap dan mewajibkan minimal satu fasilitas sebelum submit review. | Klien (scope); hasil diterima 2026-12-23 |
| 1.1 | 2026-12-27 | Syarat kirim, hak ubah listing, dan retensi audit disesuaikan dengan aplikasi; tanpa perubahan perilaku. | Penyelarasan dokumen |
