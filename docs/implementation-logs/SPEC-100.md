# Implementation Log — SPEC-100

**Spec:** [Kelola user](../specs/SPEC-100-user-management.md)
**Status:** Verified
**Implementer:** belum ditetapkan

## Riwayat

### 2026-12-27 — Implementasi kelola user

- **API:** `GET/POST /admin/accounts`, `PATCH /admin/accounts/{id}`, `POST /admin/accounts/{id}/reset-password`. Akun dengan password sementara hanya dapat melihat profil, mengganti password, dan keluar. Listing publik mensyaratkan pemilik aktif.
- **Data:** migration `0009_user_management` menambah `users.must_change_password` dan tabel `user_events`.
- **Web:** menu "Kelola user" (`/admin/users`) dan layar "Buat password baru". frontend-design dan tasteskill dijalankan; filter peran berbentuk papan kunci dan password sementara tampil pada label kunci.
- **Area/file:** `apps/api/app/{auth.py,main.py,db/models.py}`, `apps/api/migrations/versions/0009_user_management.py`, `apps/web/src/{AdminUsers.tsx,AccountPage.tsx,App.tsx,initials.ts,Discovery.css}`.
- **Validasi API:** Ruff bersih; pytest 86 tes lulus. Satu tes lama disesuaikan karena listing pemilik nonaktif kini `404`.
- **Validasi PostgreSQL 17 lokal:** migration 0008 ke 0009 dengan data lama lulus dan model sesuai skema. Dalam 30 putaran, dua admin saling mencabut akses bersamaan; selalu tersisa satu admin aktif tanpa deadlock.
- **Validasi web:** Vitest 28 tes, build, dan Playwright E2E 6 tes lulus. Enam keadaan pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** server klien; Safari, Firefox, dan ponsel fisik.
- **Batasan:** tombol "Salin password" hanya muncul pada HTTPS atau localhost karena aturan browser. Pada HTTP, password dipilih dengan klik lalu disalin manual.

### 2026-12-27 — Diterima klien

- PR #28 sudah di-merge dan di-deploy. Klien menyatakan SPEC-100 cukup dan meminta spec berikutnya; status `Verified`.
- **Belum diuji oleh implementer di server:** alur admin, karena tidak ada akun admin khusus tes.
