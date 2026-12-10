# SPEC-020 — Akun dan Kontrol Akses

**Status:** Blocked — strategi autentikasi dan verifikasi akun belum diputuskan
**Fase:** 3 — Akun dan akses
**Tanggal diperbarui:** 2026-12-10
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

## Aturan dan data

- Password tidak pernah disimpan plaintext; bila auth lokal dipilih, gunakan password hashing yang direkomendasikan framework.
- Role admin tidak dapat diberikan melalui registrasi publik.
- Respons login gagal tidak mengungkap apakah email terdaftar.
- CSRF/CORS/session expiry/cookie flags mengikuti mekanisme auth final; otorisasi tidak bergantung pada UI.

## Kontrak API / integrasi

- Endpoint usulan: `POST /auth/register`, `/auth/login`, `/auth/logout`, `GET/PATCH /users/me`.
- Kontrak final bergantung pada session cookie vs bearer token atau identity provider; sinkronkan API Outline sebelum implementasi.

## Acceptance criteria

- [ ] Registrasi menolak identitas duplikat dan input invalid dengan pesan yang aman.
- [ ] Kredensial benar membuat sesi/token sesuai kontrak; kredensial salah ditolak tanpa enumerasi akun.
- [ ] Logout membatalkan sesi/token sesuai lifecycle yang dipilih.
- [ ] Endpoint privat menolak anonim; endpoint/admin action menolak role yang salah.
- [ ] Pemilik A tidak dapat membaca atau mengubah resource privat milik pemilik B dengan mengganti identifier.
- [ ] Tes memverifikasi role/ownership di server termasuk akses langsung API, bukan hanya navigasi UI.

## Rencana validasi

- Unit/integration test login, expiry, logout, role, ownership, CSRF/CORS sesuai desain, dan pembatasan brute force.
- Security test horizontal/vertical access control dan error response.
- E2E alur register/login/logout setelah kebijakan akun disetujui.

## Dependensi dan pertanyaan terbuka

- SPEC-000; keputusan session cookie atau bearer/identity provider; email/identitas login; verifikasi akun; pembuatan akun admin; expiry/revocation.
- Blocked sampai pertanyaan teknis auth dan keputusan bisnis pemilik disetujui.

## Risiko dan batasan

- Kesalahan kontrol akses dapat membocorkan data pribadi; review security wajib sebelum `Verified`.
- Proteksi frontend adalah UX, bukan security boundary.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft; ditahan sampai keputusan auth tersedia | Menunggu review |