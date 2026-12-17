# Implementation Log — SPEC-020

**Spec:** [Akun dan Kontrol Akses](../specs/SPEC-020-identity-access.md)
**Status:** In progress
**Implementer:** GitHub Copilot

## Riwayat

### 2026-12-17 — Kontrak auth disetujui dan backend awal

- **Keputusan:** DEC-004 menetapkan email/password lokal, Argon2id, cookie session opaque 12 jam, CSRF token + same-origin check, email verification ditunda, owner menunggu approval admin, dan admin pertama melalui bootstrap CLI satu kali.
- **Implementasi:** tabel `users` dan `auth_sessions`; `properties.owner_id` nullable untuk menjaga listing demo/legacy; migration `0003_identity_access`.
- **Endpoint:** register, login, logout, CSRF token, get/update profil, approval owner oleh admin, dan read-only daftar/detail properti milik owner aktif.
- **Kontrol:** role admin tidak dapat diregistrasikan; login failure generik; session credential disimpan sebagai SHA-256 hash; cookie HttpOnly/SameSite=Lax dan Secure di luar development; CSRF + Origin check untuk mutasi; batas laju login/register.
- **Bootstrap admin:** `uv run python -m app.bootstrap_admin --name "Nama Admin" --email admin@example.com`; password dimasukkan melalui prompt dan hanya akun admin pertama yang dapat dibuat.
- **Validasi:** `uv run ruff check app tests` lulus; `uv run pytest -q` lulus, 20 tes; migration bersih berhasil mencapai `0003_identity_access`; `alembic check` melaporkan tidak ada operasi upgrade baru; uji cookie Secure production, expiry, logout, CSRF, generic error, rate limit, role, owner approval, dan horizontal read access lulus.
- **Perubahan lokal:** Compose menetapkan `KOSTARA_ENV=development` secara default supaya cookie HTTP localhost bekerja. Deployment production wajib menetapkan `KOSTARA_ENV=production`.
- **Risiko/gap:** UI register/login dan route guard frontend belum dibuat. Tulis resource owner belum tersedia karena CRUD listing milik SPEC-030; criteria akses lintas owner untuk operasi tulis tetap terbuka. Rate limiter masih in-memory per proses dan bukan kontrol memadai untuk deployment multi-worker/replica.
- **Status spec:** `In progress`; belum siap `Verified` sampai UI, operasi owner yang relevan, dan review security selesai.

### 2026-12-17 — Integrasi UI akun dan pemulihan sesi

- **Area/file:** `apps/web/src/App.tsx`, `apps/web/src/Discovery.css`, `apps/web/src/App.test.tsx`, `apps/api/app/main.py`, `apps/api/tests/test_auth.py`.
- **Implementasi:** UI dialog register/login/logout, route guard akun di UI, pemulihan status akun lewat `GET /api/users/me`, pemulihan daftar listing aktif milik owner melalui `GET /api/owner/properties`, status approval pending pemilik, dan logout berbasis CSRF.
- **Perbaikan review:** sesi kedaluwarsa sekarang ditemukan dari cookie, dihapus saat digunakan kembali, dan sesi owner aktif serta daftar listing miliknya dipulihkan setelah refresh.
- **Perbaikan deployment:** nginx meneruskan host publik beserta port, proxy Vite berhenti mengganti Host, dan rate limit registrasi dapat memakai `X-Forwarded-For` hanya saat `KOSTARA_TRUST_PROXY=true`.
- **Acceptance criteria terkait:** registrasi/login/logout UI, endpoint privat tidak terbuka tanpa sesi, role/ownership ditolak server-side, dan pemilik A tidak dapat membaca listing pemilik B.
- **Validasi berhasil dijalankan:** `cd apps/api && uv run ruff check app tests && uv run pytest -q` lulus; 21 tes API lulus. `cd apps/web && npm test` lulus 11 tes. `cd apps/web && npm run build` lulus.
- **Review:** code-review awal menemukan dan menutup pemulihan owner dan cleanup sesi kedaluwarsa.
- **Gap/risiko:** operasi tulis owner dan security review formal tetap menunggu SPEC-030 dan review independen. Rate limiter tetap in-memory per proses.
- **Status spec:** `In progress`; belum `Verified`.