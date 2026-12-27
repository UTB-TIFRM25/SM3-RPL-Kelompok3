# Implementation Log — SPEC-090

**Spec:** [Akun Saya](../specs/SPEC-090-my-account.md)
**Status:** Verified
**Implementer:** Claude Code

## Riwayat

### 2026-12-27 — Halaman akun untuk semua role (v1.0)

- **Branch:** `spec/SPEC-090-my-account`; dibuat di atas `spec/SPEC-010-ui-polish`; keduanya sudah di-merge (PR #25 dan #26).
- **API:** `PATCH /users/me` menerima perubahan email dengan password saat ini; `POST /users/me/password` mengganti password dan mengakhiri sesi lain. Tidak ada migration.
- **Web:** halaman `/akun` untuk pencari, pemilik, dan admin; menu dashboard disatukan pada satu fungsi; nama akun di dashboard membuka halaman ini.
- **Desain:** mengikuti frontend-design dan prinsip tasteskill dengan komponen yang sudah ada.
- **Area/file:** `apps/api/app/{auth.py,main.py}`, `apps/api/tests/test_account.py`, `apps/web/src/{AccountPage.tsx,App.tsx,App.test.tsx,Discovery.css}`, `apps/web/e2e/{identity-access,role-dashboards}.spec.ts`.
- **Validasi:** Ruff lulus; pytest 80 tes lulus; `npm test` 26 tes lulus; `npm run build` lulus; Playwright E2E 5 tes lulus. Data tiruan pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** server klien dengan PostgreSQL.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Desain ulang halaman akun (v1.1)

- **Alasan:** klien menanyakan penerapan skill desain; versi pertama hanya menyusun form dari komponen yang ada.
- **Desain:** frontend-design dan tasteskill dijalankan. Pembuka memakai lorong kos dengan pintu milik pengguna: papan nama mengikuti isian nama dan kunci berputar setelah password diganti. Dampak perubahan ditulis di samping form. Pencari mendapat tombol "Cari kos".
- **Area/file:** `apps/web/src/{AccountPage.tsx,Discovery.css}`.
- **Validasi:** `npm test` 26 tes lulus; `npm run build` lulus; Playwright E2E 5 tes lulus. Tujuh keadaan halaman pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Verifikasi pada server klien

- **Lingkungan:** hasil merge PR #26 dan #27 di server LAN klien dengan PostgreSQL.
- **Validasi API:** 16 pemeriksaan lulus: CSRF, syarat password untuk ganti email, email terpakai, sesi lain berakhir, dan pembatasan percobaan.
- **Validasi browser:** alur pencari pada 390px lulus, termasuk ganti password dan axe.
- **Belum diuji di server:** tampilan admin dan pemilik; keduanya hanya diuji secara lokal.
- **Data uji:** satu akun pencari tertinggal di server.
- **Status:** klien menguji dan menerima hasilnya; SPEC-090 `Verified`.
