# SPEC-000 — Fondasi Aplikasi

**Status:** Verified
**Fase:** 1 — Fondasi aplikasi
**Tanggal diperbarui:** 2026-12-10
**Sumber:** KOS-019, DEC-002, Architecture Overview, Quality Plan

## Tujuan

Menyiapkan web client dan API yang dapat dijalankan lokal, dites otomatis, dan menjadi dasar fitur berikutnya tanpa mengunci keputusan hosting produksi.

## Aktor dan alur utama

Developer menjalankan client, API, dan PostgreSQL lokal; migrasi menyiapkan database; endpoint health mengonfirmasi kesiapan API dan koneksi dependency yang memang diwajibkan.

## Scope

### Termasuk
- Frontend React + TypeScript + Vite; backend Python + FastAPI; database PostgreSQL, sesuai persetujuan klien pada 2026-12-10.
- Baseline runtime: Node.js 22 LTS, Python 3.13, PostgreSQL 17; package manager npm untuk frontend dan uv untuk backend.
- Batas modul backend modular monolith, konfigurasi environment, PostgreSQL lokal, migrasi pertama, health endpoint, dan CI dasar.
- Dokumentasi langkah setup dan contoh environment tanpa secret.

### Tidak termasuk
- Pilihan hosting/domain produksi, provider object storage, autentikasi final, monitoring berbayar, serta deployment produksi.
- Pemecahan layanan menjadi microservices.

## Aturan dan data

- URL, kredensial, dan secret berasal dari environment/config lokal yang diabaikan Git.
- Versi Node, Python, dan PostgreSQL dikunci/didokumentasikan sesuai baseline; upgrade major memerlukan peninjauan dependency dan CI.
- Migrasi dapat dijalankan pada database kosong; perubahan skema berikutnya menggunakan migrasi versioned.
- Data contoh hanya untuk development/test dan tidak menyerupai kredensial atau data pribadi nyata.

## Kontrak API / integrasi

- `GET /health` atau endpoint health setara memberi status yang tidak membocorkan konfigurasi atau rahasia.
- OpenAPI tersedia untuk kontrak API lokal. Tidak ada integrasi eksternal wajib.

## Acceptance criteria

- [x] Anggota tim dapat mengikuti README untuk menjalankan frontend, API, dan database lokal dari checkout bersih.
- [x] Lint, test dasar, dan build frontend berjalan melalui perintah terdokumentasi.
- [x] API dapat dijalankan dan health check mengembalikan status sukses; kegagalan dependency yang wajib tidak dilaporkan sebagai sehat.
- [x] Migrasi berhasil pada database kosong dan dapat diulang dengan aman sesuai tooling yang dipilih.
- [x] Tidak ada secret, file database lokal, atau data produksi yang dilacak Git.
- [x] Versi runtime/dependency dan perintah setup didokumentasikan serta konsisten dengan CI.

## Rencana validasi

- Setup smoke test dari environment bersih; lint/typecheck/test/build frontend; pytest API; health endpoint; migrate-up pada PostgreSQL test.
- Review file ignore dan konfigurasi untuk memastikan secret tidak masuk version control.

## Dependensi dan pertanyaan terbuka

- Klien menyetujui stack dan percepatan keputusan fondasi pada 2026-12-10; kesiapan anggota tim tetap dievaluasi selama implementasi.
- Hosting produksi, autentikasi, dan object storage belum diputuskan dan bukan blocker untuk scaffold lokal.

## Risiko dan batasan

- Jika kemampuan tim belum memadai, pilih stack alternatif bersama klien sebelum scaffold dibuat.
- Health endpoint tidak boleh mengekspos environment variables, DSN, atau detail internal.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft dari roadmap dan rekomendasi DEC-002 | Menunggu review |
| 1.0 | 2026-12-10 | Stack disetujui; runtime/package manager dipilih; status menjadi Ready | Klien |
| 1.1 | 2026-12-10 | Setup diverifikasi dari clone bersih; acceptance criteria terpenuhi | System analyst / reviewer |