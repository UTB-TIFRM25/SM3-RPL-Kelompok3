# Implementation Log — SPEC-020

**Spec:** [Akun dan Kontrol Akses](../specs/SPEC-020-identity-access.md)
**Status:** Verified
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

### 2026-12-17 — Security review dan validasi alur logout UI

- **Implementasi/tes:** tes UI menutup alur login lalu logout, memastikan token CSRF sesi dikirim dan UI kembali ke status signed-out.
- **Security review formal:** tidak menemukan kerentanan yang dapat dieksploitasi pada scope SPEC-020. Server-side read ownership terverifikasi untuk list/detail; akses anonim, pending, seeker, dan owner lintas akun ditolak.
- **Gap verifikasi:** isolasi ownership untuk operasi tulis belum dapat diverifikasi karena CRUD/foto listing ada di SPEC-030 yang masih Blocked. Review mencatat rate limiter in-memory per proses tidak cocok untuk multi-replica dan konfigurasi trusted proxy perlu dibatasi pada deployment yang dipercaya.
- **Validasi terbaru:** `cd apps/api && uv run ruff check app tests && uv run pytest -q` lulus (21 tes); `cd apps/web && npm test` lulus (12 tes); `cd apps/web && npm run build` lulus.
- **Status spec:** `In progress`; belum `Verified` sampai uji ownership tulis tersedia setelah SPEC-030 dan gap deployment rate limiter ditinjau.

### 2026-12-17 — E2E browser register/login/logout

- **Implementasi:** menambahkan runner Playwright dengan database SQLite sementara yang dimigrasikan ke `head`, API dan Vite pada port terpisah, serta alur browser register → login → logout. Tes memverifikasi sesi berakhir (request `/users/me` kembali 401) setelah logout.
- **Validasi:** `cd apps/web && npm run test:e2e` lulus (1 browser E2E); `npm test` lulus (12 tes); `npm run build` lulus; API Ruff lulus dan `pytest` lulus (21 tes).
- **Scope/status:** tidak mengubah kontrak atau perilaku produk. Status SPEC-020 tetap `In progress`; write-side ownership masih menunggu SPEC-030.

### 2026-12-23 — Verifikasi akhir SPEC-020 setelah SPEC-030 merge

- **Area/file:** tidak ada perubahan kode; verifikasi memakai auth/owner API, route guard, dan tes dari branch SPEC-020/SPEC-030 yang sudah merge.
- **Kriteria yang ditutup:** pemilik A tidak dapat membaca atau mengubah resource privat milik pemilik B dengan mengganti identifier.
- **Review kontrol akses:** daftar owner difilter dengan `Property.owner_id == owner.id`; akses detail/perubahan menggunakan helper yang mengikat `Property.id` dan `Property.owner_id` pada query yang sama. Tes negatif memastikan akses properti, kamar, tipe kamar, foto, dan upload lintas-owner ditolak 404 tanpa perubahan aset.
- **Bukti tes:** `test_owner_crud_is_scoped_and_inventory_does_not_trigger_review`, `test_nested_resources_cannot_cross_owner_property_boundaries`, dan `test_owner_access_is_scoped_and_admin_can_approve_owner` lulus.
- **Validasi:** `cd apps/api && uv run ruff check app tests migrations && uv run pytest -q` — Ruff lulus; 57 tes lulus (3 warning deprecation Alembic). `cd apps/web && npm test -- --run && npm run build` — 14 tes lulus dan build lulus. `cd apps/web && npm run test:e2e` — 2 browser E2E lulus.
- **Batasan/risiko:** API suite dijalankan pada worktree SPEC-030 dengan test seeder lokal tambahan; SPEC-020/SPEC-030 merged code termasuk dalam suite. Tidak ada koneksi ke PostgreSQL produksi atau klien pada verifikasi ini. Rate limiter tetap in-memory per proses dan perlu penguatan sebelum deployment multi-replica.
- **Status:** seluruh acceptance criteria SPEC-020 memiliki bukti; review dan validasi selesai. SPEC-020 `Verified`.

### 2026-12-23 — Desain ulang form masuk dan daftar (amendment v1.5)

- **Perubahan:** form masuk tampil langsung di `/owner` dan `/admin`, pilihan peran dipindah ke atas, syarat password dan tombol lihat password ditambahkan, serta pesan error autentikasi diterjemahkan di web.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx}` dan `apps/web/e2e/role-dashboards.spec.ts`; dikerjakan pada branch `spec/SPEC-010-home-login-redesign`.
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228. Data tiruan pada 1366, 900, 390, dan 320px: tidak ada overflow horizontal dan axe tidak melaporkan pelanggaran. Dashboard pemilik ikut diperiksa ulang karena memakai komponen yang sama.
- **Batasan/risiko:** belum di-deploy atau diuji pada perangkat nyata. Lupa password belum tersedia.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Penerimaan klien (v1.5)

- Klien menyatakan penyesuaian dan redesign sudah cukup dan meminta fitur berikutnya; amendment form masuk dan daftar ditandai `Verified` dengan bukti tes pada entri di atas.

### 2026-12-27 — Login lewat tunnel HTTPS diperbaiki

- **Laporan klien:** login lewat Cloudflare Tunnel ditolak `403`.
- **Penyebab:** nginx menimpa `X-Forwarded-Proto` dari tunnel dengan `http`, sehingga API menganggap origin `https` berbeda dari alamat aplikasi.
- **Perbaikan:** `apps/web/nginx.conf` meneruskan nilai `https` dari proxy di depannya; nilai lain diabaikan. Pemeriksaan origin dan CSRF di API tidak berubah. README menjelaskan syarat proxy.
- **Validasi:** nginx 1.24 lokal dengan API tes. Konfigurasi lama menolak login lewat simulasi tunnel (`403`); konfigurasi baru menerimanya beserta perubahan data. HTTP langsung tetap berfungsi, sedangkan origin situs lain dan origin `http` pada alamat `https` ditolak `403`.
- **Belum diuji:** tunnel Cloudflare yang sebenarnya.
