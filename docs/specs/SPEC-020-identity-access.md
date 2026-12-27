# SPEC-020 — Akun dan Kontrol Akses

**Status:** Verified
**Fase:** 3 — Akun dan akses
**Tanggal diperbarui:** 2026-12-23
**Sumber:** KOS-001–003, FR-01, Architecture Overview, Data Model, API Outline

## Tujuan

Pengguna dapat memperoleh sesi yang sah dan sistem membatasi data/aksi berdasarkan identitas, role, dan ownership yang diperiksa di server.

## Aktor dan alur utama

Pengguna mendaftar sesuai field yang disepakati, login, mengakses fungsi sesuai role, lalu logout. Request tanpa sesi, dengan sesi tidak valid, atau role yang tidak sesuai ditolak tanpa membocorkan data.

## Scope

### Termasuk
- Registrasi/login/logout atau integrasi identity provider sesuai keputusan.
- Role pencari, pemilik, admin; perlindungan route dan aksi pada UI serta otorisasi server.
- Kepemilikan listing untuk operasi privat, pesan error aman, dan rate limit sesuai threat review.

### Tidak termasuk
- MFA, social login, verifikasi identitas otomatis, SSO perusahaan, dan pemulihan akun via kanal yang belum disetujui.

## Aturan dan keputusan yang disetujui
- Autentikasi lokal menggunakan email dan password; role publik hanya `seeker` atau `owner`. Role admin tidak dapat dipilih saat registrasi.
- Email dinormalisasi lowercase dan unik. Password minimal 12 karakter, maksimal 128 karakter, disimpan dengan Argon2id.
- Sesi berupa token acak opaque 256-bit; hanya hash token disimpan di database. Sesi berlaku 12 jam dan dihapus pada logout.
- Sesi dikirim melalui cookie `HttpOnly`, `SameSite=Lax`; `Secure` wajib kecuali environment development. Mutasi authenticated memerlukan token CSRF acak yang tersimpan pada row sesi dan validasi Origin.
- Login gagal memakai pesan/status yang sama untuk email tidak dikenal dan password salah. Per menit, login dibatasi 5 kali per email dan registrasi 10 kali per alamat IP.
- Email verification ditunda untuk MVP; fitur produksi yang mengandalkan email belum diaktifkan.
- Registrasi pemilik membuat akun `pending_owner`; fitur pemilik ditolak sampai admin menyetujui. Admin pertama dibuat hanya lewat perintah bootstrap satu kali; admin berikutnya dibuat oleh admin lain lewat Kelola user (SPEC-100).
- Sesuai amendment SPEC-040/DEC-010, owner rejected tetap dapat login untuk melihat status dan mengirim ulang pengajuan. Pengiriman ulang boleh memperbarui nama/email secara atomik; perubahan email meminta password saat ini tetapi tidak memverifikasi alamat baru. Fitur ini tidak mengubah kebijakan umum verifikasi email MVP.

### Kontrak API
- `POST /auth/register`: menerima nama, email, password, dan role publik `seeker|owner`.
- `POST /auth/login`, `POST /auth/logout`, `GET /auth/csrf`, `GET/PATCH /users/me`.
- `POST /admin/users/{userId}/approve-owner`: admin menyetujui akun pemilik.
- `GET /owner/properties` dan `GET /owner/properties/{propertyId}` menjadi jalur baca privat minimal untuk membuktikan ownership; CRUD listing tetap SPEC-030.

## Acceptance criteria

- [x] Registrasi menolak identitas duplikat dan input invalid dengan pesan yang aman.
- [x] Kredensial benar membuat sesi/token sesuai kontrak; kredensial salah ditolak tanpa enumerasi akun.
- [x] Logout membatalkan sesi/token sesuai lifecycle yang dipilih.
- [x] Endpoint privat menolak anonim; endpoint/admin action menolak role yang salah.
- [x] Pemilik A tidak dapat membaca atau mengubah resource privat milik pemilik B dengan mengganti identifier.
- [x] Tes memverifikasi role/ownership di server termasuk akses langsung API, bukan hanya navigasi UI.

## Rencana validasi

- Unit/integration test login, expiry, logout, role, ownership, CSRF/CORS sesuai desain, dan pembatasan brute force.
- Security test horizontal/vertical access control dan error response.
- E2E alur register/login/logout setelah kebijakan akun disetujui.

## Dependensi dan pertanyaan terbuka

- SPEC-030 telah di-merge; UI auth, operasi owner tulis, dan verifikasi ownership lintas-owner sudah tersedia dan diuji.
- Keputusan autentikasi dan kebijakan owner/admin telah diputuskan pada DEC-004. API, UI, dan uji akses lintas-owner tersedia; verifikasi email ditunda untuk MVP.

## Amendment v1.5 — form masuk dan daftar

Diminta klien pada 2026-12-23. Tidak mengubah API, sesi, atau aturan password.

- [x] Pengunjung tanpa sesi di `/owner` dan `/admin` langsung melihat form masuk; di halaman awal form tetap berupa pop-up.
- [x] Pilihan peran berada di atas form pendaftaran dan menjelaskan bahwa akun pemilik perlu disetujui admin.
- [x] Syarat password minimal 12 karakter terlihat sebelum dikirim, dan password dapat ditampilkan.
- [x] Pesan gagal masuk, email terdaftar, dan terlalu banyak percobaan ditampilkan dalam bahasa Indonesia.

## Risiko dan batasan

- Review keamanan formal auth/read access ditambah verifikasi write-side ownership tercatat di implementation log. Rate limiter tetap in-memory per proses dan perlu penguatan sebelum deployment multi-replica.
- Proteksi frontend adalah UX, bukan security boundary.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft; ditahan sampai keputusan auth tersedia | Menunggu review |
| 1.0 | 2026-12-17 | Memutuskan email/password lokal, server-side cookie session, verifikasi email ditunda, approval admin untuk pemilik, dan bootstrap admin satu kali; acceptance criteria dibuat testable | Klien |
| 1.1 | 2026-12-17 | Backend register/login/session/CSRF/profile/approval/owner-read dan migration 0003 diimplementasikan; hasil awal tes dicatat | Implementer |
| 1.2 | 2026-12-17 | UI register/login/logout, pemulihan sesi owner, tampilan status pending owner, dan cleanup sesi kedaluwarsa ditambahkan; hasil tes akhir masih menunggu review | Implementer |
| 1.3 | 2026-12-23 | Menutup kriteria akses lintas-owner menggunakan bukti API SPEC-030 yang telah merge, menguji kontrol read/write dan nested resources, serta menandai spec Verified. | Analyst/QA |
| 1.4 | 2026-12-23 | Mendokumentasikan status rejected dan perubahan email saat pengajuan ulang sesuai DEC-010; implementasi dan bukti validasi berada di log SPEC-040. | Klien |
| 1.5 | 2026-12-23 | Desain ulang form masuk/daftar dan form langsung pada halaman terlindungi. | Klien (permintaan); hasil diterima 2026-12-23 |
| 1.6 | 2026-12-27 | Pembuatan admin berikutnya dirujuk ke SPEC-100 dan batas laju ditulis sesuai kode; tanpa perubahan perilaku. | Penyelarasan dokumen |
