# Keputusan, Asumsi, Risiko, dan Pertanyaan Terbuka

Dokumen ini mencegah asumsi teknis/bisnis dianggap sebagai keputusan final.

## 1. Asumsi sementara
| ID | Asumsi | Status |
|---|---|---|
| A-01 | Produk pertama berupa web responsif | Diterapkan sejak SPEC-010 |
| A-02 | Listing yang tampil publik harus disetujui admin | Diterapkan pada API publik (SPEC-010); proses persetujuannya tersedia sejak SPEC-050 |
| A-03 | Harga ditampilkan dalam IDR | Diterapkan pada kontrak MVP |
| A-04 | Database relasional digunakan untuk data inti | Diputuskan DEC-002 |
| A-05 | Foto disimpan di object storage | Diputuskan DEC-005 |
| A-06 | Empat sprint adalah rencana awal, durasi 1–2 minggu | Berdasarkan materi awal; kapasitas perlu validasi |
| A-07 | Pembayaran sewa tidak termasuk MVP | Usulan pembatasan ruang lingkup |
| A-08 | Chat internal, peta, dan rating dapat dipindah ke sprint lanjutan | Rekomendasi pengendalian scope |

## 2. Pertanyaan produk — perlu jawaban sebelum implementasi terkait
1. Siapa target pasar awal: mahasiswa, pekerja, atau keduanya?
2. Area peluncuran pertama di kota/daerah mana?
3. [Diterapkan pada SPEC-010] Listing approved dapat dilihat tanpa login; alamat lengkap hanya untuk akun aktif yang login (DEC-005).
4. [Diputuskan DEC-004/010] Akun pemilik disetujui atau ditolak manual oleh admin; bukti yang harus diperiksa admin belum ditetapkan.
5. [Diputuskan DEC-005/006] Harga berbeda per tipe kamar; satu periode `day`, `week`, atau `month` berlaku per properti.
6. [Diputuskan DEC-005] Satu listing mewakili satu properti dengan beberapa tipe kamar; ketersediaan dicatat per kamar fisik.
7. [Diputuskan DEC-005/006] Status kamar adalah available, occupied, maintenance, needs_reconciliation, atau retired.
8. [Diputuskan DEC-011/012] Checklist dan aturan keputusan admin diterapkan pada SPEC-050.
9. [Diputuskan DEC-005/006] Edit konten/harga/foto/tipe pada listing approved masuk review ulang dan listing disembunyikan; perubahan inventaris saja tidak.
10. [Diputuskan DEC-013] Pencari menghubungi pemilik lewat WhatsApp; nomor terlihat setelah masuk.
11. Apakah ulasan hanya boleh dibuat oleh penghuni terverifikasi?
12. Apakah ada fitur pelaporan listing dan proses penanganannya?
13. Apakah ada pembayaran/booking di fase berikutnya?
14. Apakah produk memiliki biaya listing atau model bisnis lain?
15. [Diputuskan DEC-011] Pemilik memilih fasilitas dari katalog tetap.
16. [Diterapkan pada SPEC-040 v1.4] Dashboard pemilik memakai kerangka sidebar yang sama dengan admin.
17. Berapa lama data listing arsip dari akun yang dihapus disimpan?

## 3. Pertanyaan teknis
1. Hosting, domain, dan anggaran awal apa yang tersedia?
2. [Terselesaikan oleh DEC-004] Apakah autentikasi dibuat di aplikasi atau memakai identity provider? Untuk web browser, bagaimana strategi cookie/session, CSRF, dan CORS?
3. Siapa yang mengelola PostgreSQL, backup, dan akses lingkungan?
4. [Diputuskan DEC-005] Foto memakai Backblaze B2; batas 10 MB per foto, 10 foto per listing, JPEG/PNG/WebP.
5. [Diputuskan DEC-016] Peta memakai OpenFreeMap tanpa kunci API dan tanpa biaya.
6. Target performa dan jumlah pengguna bersamaan?
7. Target availability, RPO, dan RTO?
8. Apakah perlu notifikasi email/WhatsApp, termasuk lupa password lewat email? Saat ini password direset oleh admin.
9. Apakah aplikasi harus memenuhi ketentuan privasi atau regulasi tertentu yang berlaku?

## 4. Decision log
Tambahkan keputusan baru di atas baris terbaru.

| ID | Tanggal | Keputusan | Alasan | Pemutus | Dampak |
|---|---|---|---|---|---|
| DEC-018 | 2026-12-27 | Kolom Area pada pencarian menampilkan saran saat mengetik, dan memilih saran menandai titik di peta. Implementer memilih Photon sebagai sumbernya. | Nominatim melarang saran otomatis; Photon dibuat untuk itu dan memakai data yang sama. | Klien (fitur); implementer (layanan) | Menggantikan bagian DEC-016 yang menunda pencarian lewat ketikan, khusus untuk nama area. |
| DEC-017 | 2026-12-27 | Nama area listing diambil dari pin lewat Nominatim yang dipanggil server, dan tidak dapat diketik. Bila gagal, pemilik mencoba lagi. Pencarian area dan peta menjadi satu kolom. | Nama area seragam; dari uji beberapa kota, Nominatim memberi kelurahan, kecamatan, dan kota paling lengkap. | Klien | Pembuatan listing bergantung pada layanan luar; aturan 1 permintaan per detik dipenuhi dengan jeda dan cache. |
| DEC-016 | 2026-12-27 | Lokasi memakai MapLibre dan OpenFreeMap (data OpenStreetMap). Titik wajib sebelum listing dikirim; listing lama tetap tayang. Pengunjung anonim hanya melihat lokasi perkiraan. Jarak berupa garis lurus. Pencarian alamat lewat ketikan ditunda. | Gratis dan tanpa kunci API; menjaga privasi yang sama dengan alamat lengkap; Nominatim publik dibatasi 1 permintaan per detik dan melarang saran otomatis. | Klien | SPEC-120 dipisahkan dari SPEC-070; membutuhkan migration baru. |
| DEC-015 | 2026-12-27 | Admin mengelola akun dari dashboard: buat, edit, ganti role termasuk admin, nonaktifkan, reset dengan password sementara yang wajib diganti, dan hapus. Selalu ada minimal satu admin. Menghapus akun mengarsipkan listingnya dan menghapus nomor WhatsApp; riwayat moderasi tetap ada. Tindakan admin dicatat. Semua role dapat mengubah nama, email, dan password sendiri. | Pengelolaan akun sebelumnya hanya lewat perintah di server. | Klien | Dipecah menjadi SPEC-090, SPEC-100, dan SPEC-110. |
| DEC-014 | 2026-12-27 | SPEC-060 ditunda; aplikasi belum direncanakan untuk dipublikasikan. | Hosting, backup, dan hardening belum dibutuhkan untuk pemakaian di jaringan lokal. | Klien | SPEC-060 `Deferred`; wajib dibuka kembali sebelum aplikasi dibuka ke publik atau memakai data pengguna nyata. |
| DEC-013 | 2026-12-27 | Pencari menghubungi pemilik lewat tombol WhatsApp; satu nomor per listing; nomor hanya terlihat oleh pengguna yang sudah masuk. Chat internal tetap ditunda. | Memberi jalur kontak sebelum pilot tanpa membangun chat, dan membatasi penyebaran nomor. | Klien | SPEC-080 dipisahkan dari SPEC-070; migration `0008_property_contact`. |
| DEC-012 | 2026-12-23 | Kebijakan moderasi SPEC-050: tolak dan minta revisi wajib beralasan (maks. 500 karakter, terlihat oleh pemilik listing); keduanya dapat diperbaiki dan diajukan ulang; semua admin dapat menurunkan listing approved menjadi `needs_revision` dengan alasan. | Memberi pemilik jalur koreksi dan memungkinkan admin menarik listing bermasalah. | Klien | SPEC-050 diperbarui menjadi Ready pada branch-nya sendiri setelah amendment SPEC-030 merge. |
| DEC-011 | 2026-12-23 | Fasilitas dipilih dari katalog tetap berisi sepuluh nama; minimal satu fasilitas wajib sebelum listing dikirim untuk ditinjau, foto tetap opsional. | Memenuhi aturan PRD dan menjaga filter pencarian konsisten. | Klien | SPEC-030 v1.0; migration `0006_facility_catalog`, API, dan form pemilik. |
| DEC-010 | 2026-12-23 | Admin dapat menolak akun owner pending dengan alasan opsional (maks. 500 karakter). Akun rejected tetap dapat login, melihat alasan, memperbarui nama/email, lalu mengirim ulang setelah minimal satu perubahan dalam satu aksi atomik. Perubahan email meminta password saat ini tetapi tidak memerlukan verifikasi alamat baru. Pengajuan ulang menghapus alasan terakhir; riwayat atau snapshot profil tidak disimpan. | Memberi pemilik jalur koreksi yang dapat dilakukan sendiri, menjaga integritas sesi saat email login berubah, dan membatasi data alasan yang disimpan. | Klien | SPEC-040 v0.9 disetujui; status akun dan alasan memerlukan migration, approval UI/API mendapatkan aksi reject, dan owner memperoleh alur pengajuan ulang atomik. |
| DEC-009 | 2026-12-23 | Dashboard owner dan admin dipisah menjadi portal role terpisah dengan satu login/sesi dan pengarahan seeker→discovery, owner→`/owner`, admin→`/admin`. Fungsi admin awal dibatasi pada persetujuan owner; moderasi listing tetap terpisah. Dashboard diberi ID SPEC-040; moderasi, pilot, dan fitur lanjutan bergeser ke SPEC-050/060/070. | Memisahkan alur pengelolaan dari discovery dan tidak mencampur approval owner dengan moderasi listing yang kebijakannya belum diputuskan. | Klien | SPEC-040 v0.2 disetujui dan endpoint antrean owner pending dicatat di API Outline; implementasi menunggu SPEC-020/SPEC-030 selesai dan merge. |
| DEC-008 | 2026-12-23 | Untuk verifikasi SPEC-030, acceptance criterion re-review dipisah: SPEC-030 bertanggung jawab memindahkan listing approved ke `pending_review` dan menyembunyikannya; approval/re-publicasi ditangani SPEC-050. Klien menerima mock B2 untuk verifikasi kontrak kode, dengan live integration dicatat sebagai risiko deployment. | Menjaga batas scope antara owner listing dan moderasi admin serta membedakan verifikasi kode dari validasi layanan produksi. | Klien | SPEC-030 v0.5 diperbarui; kriteria visibility setelah moderator approve menjadi bagian verifikasi SPEC-050. |
| DEC-007 | 2026-12-17 | Foto listing legacy yang sebelumnya berupa URL eksternal tidak otomatis di-fetch/copy ke B2 dan tidak disajikan oleh API baru; URL disimpan sebagai metadata dan owner mengunggah ulang. | Menghindari ketergantungan migrasi pada URL pihak ketiga dan mencegah API baru tetap mengekspos sumber eksternal yang tidak dikelola. | Klien | SPEC-030 v0.4 memperjelas migration/UI owner; pemilik perlu mengunggah ulang foto agar tampil kembali. |
| DEC-006 | 2026-12-17 | Menyempurnakan dan menyetujui SPEC-030: satu periode harga per properti; re-review hanya untuk edit konten/harga/foto/tipe; kamar permanen memakai status retired; submit review mewajibkan nama, deskripsi, area, ≥1 tipe dengan harga, dan ≥1 unit aktif yang direkonsiliasi; alamat/foto opsional; retensi audit pada SPEC-050; sorting harga mewajibkan periode; property legacy tanpa baris kamar mendapat tipe Legacy tanpa unit; alamat hanya pada detail akun aktif; foto memakai bucket privat dengan URL sementara. | Menjaga sorting harga dapat dipahami, ketersediaan tetap mutakhir, dan migration tidak menebak inventaris. | Klien | SPEC-030 v0.3 disetujui dan Ready untuk implementasi pada branch `spec/SPEC-030-owner-listings`. |
| DEC-005 | 2026-12-17 | Untuk SPEC-030: satu listing per properti dengan beberapa tipe kamar; inventaris kamar individual; harga per tipe dengan periode day/week/month; semua akun aktif terautentikasi boleh melihat alamat lengkap; semua edit listing approved memerlukan review ulang dan listing disembunyikan selama review; foto memakai Backblaze B2 (10 MB/foto, maks. 10 foto/listing, JPEG/PNG/WebP), privat sampai listing approved; audit hanya menyimpan aktor/resource/aksi/waktu/nama field; agregat lama dimigrasikan dengan unit tersedia dipertahankan dan unit lain needs_reconciliation. | Menetapkan model dan batas akses/upload agar acceptance criteria dan migrasi dapat diuji tanpa mengasumsikan status kamar lama. | Klien | Draft SPEC-030 v0.2 dan Data Model/API Outline diperbarui; menunggu persetujuan akhir scope, detail address-on-detail, retensi audit, dan delivery URL sebelum Ready. |
| DEC-004 | 2026-12-17 | SPEC-020 memakai email/password lokal, opaque DB-backed session cookie 12 jam, CSRF token + Origin check, email verification ditunda untuk MVP, owner menunggu approval admin, dan admin pertama dibuat via perintah bootstrap satu kali. | Menyediakan auth browser yang dapat direvoke tanpa menyimpan bearer token di client; verifikasi owner menjaga akses listing. | Klien | SPEC-020 Ready; sesi, user, approval owner, bootstrap admin, dan kontrol ownership menjadi kontrak implementasi. |
| DEC-003 | 2026-12-10 | Klien menyetujui stack; untuk Fase 1 dipilih Node.js 22 LTS + npm, Python 3.13 + uv, dan PostgreSQL 17. Hosting produksi, auth, dan object storage tetap terbuka. | Menghilangkan blocker scaffold lokal sambil memilih runtime yang matang dan tooling lockfile/reproducible. | Klien menyetujui stack dan percepatan; analyst menetapkan baseline runtime/package manager. | SPEC-000 menjadi Ready; scaffold dapat dimulai di lokal tanpa mengunci deployment produksi atau fitur yang belum diputuskan. |
| DEC-002 | 2026-12-10 | Stack MVP React + TypeScript + Vite; Python + FastAPI; PostgreSQL; SQLAlchemy 2 + Alembic dikonfirmasi melalui persetujuan klien dan DEC-003. | Memenuhi kebutuhan web responsif, pencarian publik, dashboard multi-role, dan API terstruktur tanpa menambah kompleksitas microservices/SSR sebelum diperlukan. | Klien menyetujui stack pada 2026-12-10; baseline runtime diputuskan pada DEC-003. | Frontend menjadi aplikasi React dengan routing klien; FastAPI menyediakan REST API `/api/v1`; hosting, auth, storage, dan provider pihak ketiga tetap terbuka. |
| DEC-001 | 2026-10-21 | Dokumen awal menggunakan PRD, Product Backlog, dan empat sprint sebagai baseline | Menyelaraskan dokumentasi dengan materi proyek | Belum ditetapkan | Perlu validasi sebelum implementasi |

## 5. Risk register
| ID | Risiko | Kemungkinan | Dampak | Mitigasi / tindakan |
|---|---|---|---|---|
| R-01 | Ruang lingkup Sprint 4 terlalu besar | Sedang | Tinggi | Prioritaskan verifikasi dan kesiapan operasional; fitur lain dapat ditunda |
| R-02 | Data ketersediaan kedaluwarsa | Tinggi | Tinggi | Tampilkan waktu pembaruan, pengingat pemilik, mekanisme pelaporan |
| R-03 | Listing palsu | Sedang | Tinggi | Moderasi, audit trail, laporan pengguna |
| R-04 | Ulasan tidak autentik | Sedang | Sedang | Tentukan bukti kelayakan dan moderasi |
| R-05 | Upload foto berisiko atau mahal | Sedang | Sedang | Batas ukuran/jenis, validasi konten, kompresi, lifecycle storage |
| R-06 | Kebutuhan hosting produksi belum jelas | Sedang | Sedang | Spike teknis singkat sebelum komitmen implementasi |
| R-07 | Listing pemilik tidak dapat terbit sebelum moderasi tersedia | Selesai | Tinggi | Ditutup oleh SPEC-050 |

## 6. Langkah berikutnya yang direkomendasikan
1. Bila aplikasi akan dipublikasikan, buka kembali SPEC-060 dan tentukan hosting, HTTPS, serta backup.
2. Tinjau hasil SPEC-120 (lokasi di peta).
3. Setelahnya, pilih fitur berikutnya dari SPEC-070 atau lupa password lewat email, lalu siapkan spec-nya.
