# Implementation Log — SPEC-120

**Spec:** [Lokasi di Peta dan Pencarian Terdekat](../specs/SPEC-120-map-location.md)
**Status:** Implemented
**Implementer:** Claude Code

## Riwayat

### 2026-12-27 — Implementasi peta dan pencarian jarak

- **API:** `GET /properties` menerima `lat`, `lng`, `radius_km`, dan `sort=distance`; detail memuat `location`. Titik wajib sebelum listing dikirim atau disetujui. Anonim hanya menerima lokasi perkiraan, dan jarak selalu dihitung dari sana.
- **Data:** migration `0011_property_location` menambah `properties.latitude` dan `properties.longitude`.
- **Web:** satu komponen peta dipakai di pencarian, detail kos, form pemilik, dan tinjauan admin. Pin berbentuk kos dengan satu jendela menyala. Arahan frontend-design dan tasteskill diikuti. Dependensi baru: `maplibre-gl` 6, dimuat hanya saat peta dibuka.
- **Area/file:** `apps/api/app/{main.py,schemas.py,seed_demo.py,db/models.py}`, `apps/api/migrations/versions/0011_property_location.py`, `apps/web/src/{LocationMap.tsx,App.tsx,Discovery.css}`.
- **Validasi API:** Ruff bersih; pytest 102 tes lulus.
- **Validasi PostgreSQL 17 lokal:** migration dari `0010` pada 250 listing lama lulus dan model sesuai skema. Dengan 5.000 titik acak, isi hasil radius 1, 3, 5, dan 10 km sama dengan rumus haversine; selisih angka jarak paling besar 0,05 km karena pembulatan satu desimal.
- **Validasi web:** Vitest 34 tes, build, dan Playwright E2E 6 tes lulus; E2E memakai gaya peta tiruan. Dengan peta asli OpenFreeMap, lima keadaan pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran. Ketukan, geseran, keyboard, lokasi saat ini, dan peta gagal dimuat diperiksa.
- **Ditemukan dan diperbaiki:** keterangan sumber peta menembus bilah kontak pada dialog detail.
- **Belum diuji:** server klien; Safari, Firefox, dan ponsel fisik.
- **Batasan:** jarak memakai bidang datar di sekitar titik, cukup untuk radius sampai 10 km. Tombol lokasi saat ini tidak muncul pada HTTP. Kode peta sekitar 1,5 MB sebelum kompresi.
