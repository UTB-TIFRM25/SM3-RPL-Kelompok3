# Implementation Log — SPEC-110

**Spec:** [Hapus user dan riwayat tindakan admin](../specs/SPEC-110-user-deletion-history.md)
**Status:** Verified
**Implementer:** Claude Code

## Riwayat

### 2026-12-27 — Implementasi hapus akun dan riwayat

- **API:** `DELETE /admin/accounts/{id}` dan `GET /admin/account-events`. Persetujuan dan penolakan pemilik ikut dicatat. Setiap perubahan listing memeriksa ulang akun pemilik di bawah kunci, sehingga penghapusan tidak menyisakan listing aktif atau nomor WhatsApp.
- **Data:** migration `0010_account_deletion` menambah `users.deleted_at`. Baris akun disamarkan, bukan dihapus, karena riwayat moderasi merujuk ke sana.
- **Web:** konfirmasi hapus di "Kelola user" dan halaman "Riwayat akun" (`/admin/riwayat`). frontend-design dan tasteskill dijalankan; riwayat berbentuk buku catatan yang dikelompokkan per hari.
- **Area/file:** `apps/api/app/{main.py,db/models.py}`, `apps/api/migrations/versions/0010_account_deletion.py`, `apps/web/src/{AdminHistory.tsx,AdminUsers.tsx,App.tsx,Discovery.css}`.
- **Validasi API:** Ruff bersih; pytest 89 tes lulus.
- **Validasi PostgreSQL 17 lokal:** migration lulus dan model sesuai skema. Dalam 25 penghapusan sambil pemilik mengubah dan membuat listing, tidak ada listing aktif atau nomor yang tersisa dan tidak ada deadlock. Uji 30 putaran dua admin dari SPEC-100 diulang dan lulus.
- **Validasi web:** Vitest 29 tes, build, dan Playwright E2E 6 tes lulus. Empat keadaan pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** server klien; Safari, Firefox, dan ponsel fisik.
- **Batasan:** alamat, deskripsi, dan foto listing yang diarsipkan tetap tersimpan sesuai scope. Alasan penolakan listing yang ditulis admin juga tetap ada.

### 2026-12-27 — Diterima klien

- PR #32 sudah di-merge dan di-deploy. Klien menghapus beberapa akun di server, menyatakan berhasil, dan menyetujui status `Verified`.
- **Validasi server oleh implementer (hanya membaca):** health dan database `ok`; berkas JavaScript yang disajikan bernama sama dengan build lokal; `GET /admin/accounts`, `GET /admin/account-events`, dan `DELETE /admin/accounts/{id}` tanpa sesi ditolak `401`; riwayat dikirim dengan `no-store`.
- **Tes ulang pada kode `main`:** Ruff bersih; pytest 89, Vitest 29, dan Playwright E2E 6 tes lulus. Pada PostgreSQL 17 lokal, 25 penghapusan bersamaan dengan perubahan listing bersih tanpa deadlock.
- **Belum diuji oleh implementer di server:** alur admin setelah login, karena tidak ada akun admin khusus tes.

### 2026-12-27 — Penyelarasan seluruh dokumentasi

- **Perubahan:** README, dokumen 01–10, dan spec dicocokkan dengan kode serta skema OpenAPI. Kebutuhan akun mendapat ID FR-13–14 dan KOS-023–025. Tidak ada perubahan kode.
- **Tidak diubah:** isi log lama dan decision log, karena keduanya catatan sejarah.
