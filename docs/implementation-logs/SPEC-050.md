# Implementation Log — SPEC-050

**Spec:** [Moderasi dan Audit](../specs/SPEC-050-moderation.md)
**Status:** Verified
**Implementer:** Claude Code

## Riwayat

### 2026-12-23 — Moderasi listing (v1.0)

- **Branch:** `spec/SPEC-050-moderation` dari `main` setelah PR #20.
- **API:** antrean dan detail admin, setujui, tolak, serta minta revisi/turunkan listing. Payload pemilik memuat riwayat keputusan tanpa nama admin.
- **Data:** migration `0007_moderation_events`; aktor, status lama/baru, alasan, dan waktu disimpan per keputusan.
- **Web:** menu "Tinjau listing" pada dashboard admin (`/admin/listing`), detail dengan foto dan checklist, pop-up alasan, serta alasan dan riwayat pada dashboard pemilik. Desain mengikuti frontend-design dan prinsip tasteskill dengan komponen dashboard yang ada.
- **Konsistensi:** semua perubahan listing oleh pemilik kini mengunci baris listing, sehingga isi yang diubah bersamaan dengan persetujuan tidak dapat tayang tanpa ditinjau.
- **Area/file:** `apps/api/app/{main.py,schemas.py,db/models.py}`, `apps/api/migrations/versions/0007_moderation_events.py`, `apps/api/tests/{test_moderation.py,test_owner_migration.py,playwright_app.py}`, `apps/web/src/{App.tsx,App.test.tsx,Discovery.css}`, `apps/web/e2e/moderation.spec.ts`.
- **Validasi:** Ruff lulus; pytest 66 tes lulus; `npm test` 23 tes lulus; `npm run build` lulus; Playwright E2E 5 tes lulus, termasuk setujui, turunkan, kirim ulang, dan tolak beserta visibilitas publiknya. Data tiruan pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** migration dan penguncian baris pada PostgreSQL yang berjalan. Tes lokal memakai SQLite; untuk PostgreSQL hanya SQL migration yang diperiksa.
- **Deploy:** jalankan `alembic upgrade head`, lalu perbarui image API dan web bersamaan karena web baru memerlukan `moderation_history` dari API.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Verifikasi pada server klien

- **Lingkungan:** hasil merge PR #21 di server LAN klien dengan PostgreSQL dan penyimpanan foto aktif.
- **Validasi API:** 27 pemeriksaan lulus: akses per role, CSRF, alasan wajib, conflict `409`, visibilitas publik, riwayat, dan pengajuan ulang.
- **Penguncian baris:** enam kali persetujuan dan perubahan isi dikirim bersamaan; isi yang belum ditinjau tidak pernah tayang.
- **Validasi browser:** setujui, turunkan, kirim ulang, dan deteksi perubahan saat ditinjau berjalan tanpa error server.
- **Data uji:** satu akun pemilik dan satu listing uji yang sudah diarsipkan tertinggal di server.
- **Status:** klien menyetujui hasilnya; SPEC-050 `Verified`.
