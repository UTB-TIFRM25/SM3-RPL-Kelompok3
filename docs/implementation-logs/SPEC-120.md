# Implementation Log — SPEC-120

**Spec:** [Lokasi di Peta dan Pencarian Terdekat](../specs/SPEC-120-map-location.md)
**Status:** Verified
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

### 2026-12-27 — Area dari pin dan pencarian satu kolom (spec 1.1)

- **Permintaan klien:** peta disatukan dengan kolom Area; area listing hanya berasal dari peta dan terisi otomatis.
- **Pemilihan layanan:** label peta, Photon, dan Nominatim dibandingkan pada 9 titik; Nominatim juga dicoba pada 11 titik lain. Klien memilih Nominatim lewat server.
- **API:** `GET /owner/area`; create dan update menentukan `area` dari titik dan mengabaikan nilai dari klien. Titik wajib saat create. Tidak ada migration baru.
- **Web:** kolom Area memuat isian dan tombol "Buka peta". Pada form pemilik, area hanya dapat dibaca.
- **Area/file:** `apps/api/app/{areas.py,main.py,schemas.py}`, `apps/web/src/{App.tsx,Discovery.css}`, `docker-compose.yml`, `README.md`.
- **Validasi API:** Ruff bersih; pytest 114 tes lulus. Layanan asli dicoba langsung pada 5 titik: 4 nama benar, 1 titik di laut ditolak, dengan jeda sekitar 1 detik.
- **Validasi web:** Vitest 34 tes, build, dan Playwright E2E 6 tes lulus. Enam keadaan pada 1366, 900, 390, dan 320px dengan peta asli: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran. Beberapa tes sempat kehabisan waktu saat tiga rangkaian browser dijalankan bersamaan; semuanya lulus saat diulang terpisah.
- **Belum diuji:** server klien, termasuk akses internet dari container API; Safari, Firefox, dan ponsel fisik.

### 2026-12-27 — Saran area saat mengetik (spec 1.2)

- **Permintaan klien:** mengetik area menampilkan pilihan; memilihnya menandai titik di peta.
- **Pemilihan layanan:** Nominatim melarang saran saat mengetik, sehingga dipakai Photon. Dari 12 kata kunci, nama area ditemukan dengan baik; nama kampus tidak dapat diandalkan sehingga tidak ditawarkan.
- **API:** `GET /areas`. Dusun, RW, perumahan, titik ganda, dan hasil di luar Indonesia disaring. Tidak ada migration baru.
- **Web:** `AreaInput.tsx` menampilkan saran; pilihan membuka peta dan menulis "3 km dari Dago". Arahan frontend-design dan tasteskill diikuti.
- **Validasi API:** Ruff bersih; pytest 116 tes lulus. Layanan asli dicoba dengan 7 kata kunci.
- **Validasi web:** Vitest 35 tes, build, dan Playwright E2E 6 tes lulus. Daftar saran dan hasil pilihan pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** server klien; Safari, Firefox, dan ponsel fisik.

### 2026-12-27 — Diterima klien

- PR #36, #37, dan #38 sudah di-merge dan di-deploy. Klien menyatakan fitur peta sudah cukup dan menyetujui status `Verified` bila validasi aman.
- **Validasi server oleh implementer (hanya membaca):** health dan database `ok`; berkas JavaScript dan CSS yang disajikan bernama sama dengan build lokal; pencarian jarak menjawab `200` dan masukan salah ditolak `422`; `GET /owner/area` tanpa sesi ditolak `401`.
- **Alur pencari di server (Chromium, 1366 dan 390px):** saran "dago" muncul, pilihan menandai peta, jarak 5 km dan hapus titik berfungsi, tanpa error atau overflow horizontal. Tombol lokasi saat ini tidak tampil karena server memakai HTTP.
- **Tes ulang pada kode `main`:** Ruff bersih; pytest 116, Vitest 35, dan Playwright E2E 6 tes lulus. Pada PostgreSQL 17 lokal, hasil keempat radius sama dengan perhitungan acuan.
- **Belum diuji oleh implementer di server:** hasil kos menurut jarak, karena belum ada listing publik; form pemilik setelah login; Safari, Firefox, dan ponsel fisik.
