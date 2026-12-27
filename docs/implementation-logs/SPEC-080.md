# Implementation Log — SPEC-080

**Spec:** [Kontak Pemilik lewat WhatsApp](../specs/SPEC-080-owner-contact.md)
**Status:** Verified
**Implementer:** Claude Code

## Riwayat

### 2026-12-27 — Tombol WhatsApp per listing (v1.0)

- **Branch:** `spec/SPEC-080-owner-contact`; dibuat di atas commit dokumentasi yang menandai SPEC-050 `Verified`.
- **API dan data:** migration `0008_property_contact`; normalisasi nomor Indonesia; nomor wajib sebelum dikirim atau disetujui; `has_contact` dan `contact_phone` pada detail publik, dengan nomor hanya untuk akun aktif yang sudah masuk.
- **Web:** kolom nomor pada form pemilik, nomor pada halaman tinjau admin, dan bagian kontak yang tetap terlihat di detail kos. Masuk dari detail kos tidak menutup atau memindahkan pengguna dari detail tersebut.
- **Desain:** mengikuti frontend-design dan prinsip tasteskill dengan komponen yang sudah ada.
- **Area/file:** `apps/api/app/{main.py,schemas.py,db/models.py}`, `apps/api/migrations/versions/0008_property_contact.py`, `apps/api/tests/{test_contact.py,test_owner_listings.py,test_owner_migration.py}`, `apps/web/src/{App.tsx,App.test.tsx,Discovery.css}`, `apps/web/e2e/{moderation,owner-listings}.spec.ts`.
- **Validasi:** Ruff lulus; pytest 77 tes lulus; `npm test` 24 tes lulus; `npm run build` lulus; Playwright E2E 5 tes lulus. Data tiruan pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** migration pada PostgreSQL yang berjalan (SQL-nya sudah diperiksa) dan membuka WhatsApp dengan nomor asli.
- **Deploy:** jalankan `alembic upgrade head`, lalu perbarui image API dan web bersamaan.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Verifikasi pada server klien

- **Lingkungan:** hasil merge PR #23 di server LAN klien; migration `0008_property_contact` sudah aktif pada PostgreSQL.
- **Validasi API:** 22 pemeriksaan lulus: format nomor, syarat kirim, akses anonim dan pencari, serta tinjau ulang setelah nomor diganti.
- **Validasi browser:** 9 pemeriksaan lulus pada 1366 dan 390px, termasuk masuk dari detail kos dan isi tautan WhatsApp.
- **Belum diuji:** percakapan WhatsApp dengan nomor asli; hanya tautannya yang diperiksa.
- **Data uji:** satu akun pemilik, satu akun pencari, dan satu listing uji yang sudah diarsipkan tertinggal di server.
- **Status:** klien menerima hasilnya; SPEC-080 `Verified`.
