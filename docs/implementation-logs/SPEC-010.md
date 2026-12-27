# Implementation Log — SPEC-010

**Spec:** [Penemuan Kos Publik](../specs/SPEC-010-public-discovery.md)
**Status:** Verified
**Implementer:** GitHub Copilot; Claude Code (sejak v1.3)

## Riwayat

Prototype statis pada `docs/mockup/index.html` adalah artefak mockup, bukan bukti implementasi API atau acceptance criteria SPEC-010.

### 2026-12-16 — SPEC-010 disetujui dan implementasi dimulai

- **Task / commit / PR:** branch `spec/SPEC-010-public-discovery`; belum ada commit/PR.
- **Implementer / reviewer:** GitHub Copilot / menunggu review klien.
- **Spec version dan acceptance criteria:** SPEC-010 versi 1.0; area generic, harga berperiode, fasilitas AND, sorting, page/limit bounded, dan demo data dev-only ditetapkan.
- **Perubahan aktual dan area/file terdampak:** refinement spec dan registry; kode implementasi menyusul.
- **Keputusan atau perubahan scope:** kota peluncuran belum dikunci; query menerima area teks generik. Demo data harus eksplisit dan berlabel.
- **Validasi:** belum dijalankan untuk implementasi; belum ada perubahan kode fitur.
- **Risiko, gap, atau known issue:** belum ada listing bisnis nyata untuk ditampilkan; demo seed akan tersedia terpisah untuk development saja.
- **Langkah berikutnya:** implementasikan schema/API publik dan UI pencarian; perbarui entri ini dengan bukti aktual.

### 2026-12-16 — Docker runtime configuration dan remote dev seed

- **Task / commit / PR:** branch `spec/SPEC-010-public-discovery`; belum ada commit/PR.
- **Implementer / reviewer:** GitHub Copilot / menunggu review klien.
- **Spec version dan acceptance criteria:** SPEC-010 versi 1.1; Docker runtime variables ditambahkan pada scope SPEC-010.
- **Perubahan aktual dan area/file terdampak:** Dockerfile API memakai runtime `DATABASE_URL` dan `PORT`; Dockerfile web memakai template Nginx yang menyubstitusi `API_UPSTREAM` saat container start; Compose memiliki service `db`, `api`, `web`, dan profile `tools` untuk migration; README menjelaskan environment runtime dan deployment image; publish workflow membaca `DOCKERHUB_USERNAME` sebagai Actions variable dan `DOCKERHUB_TOKEN` sebagai Actions secret.
- **Keputusan atau perubahan scope:** remote demo seed hanya diizinkan dengan `KOSTARA_ENV=development` dan opt-in `KOSTARA_ALLOW_REMOTE_DEMO_SEED=1`; data disimpan dengan `is_demo=true`. Empat listing contoh ditambahkan ke database development yang diberikan klien.
- **Validasi:** backend Ruff dan 8 tes lulus; frontend lint, 4 tes, build, dan `npm audit` (0 vulnerability) lulus; kedua Docker image dibangun lokal. Runtime test membuktikan API memakai `PORT=8123` dan `DATABASE_URL` runtime, Nginx mengganti `API_UPSTREAM=api:8123` tanpa menghapus `$host`/`$scheme`, frontend HTTP 200 dan proxy health HTTP 200. Docker Compose config valid; migration profile sukses, Compose menjalankan DB/API/web dan UI/proxy health memberi HTTP 200 dengan port host alternatif 18000/18080 karena 8000 telah digunakan. Database remote terverifikasi berada di migration `0002_public_discovery`; 4 listing demo/4 fasilitas terlihat via API; seed kedua menambahkan 0 record.
- **Risiko, gap, atau known issue:** publish ke DockerHub belum dijalankan karena `DOCKERHUB_USERNAME` variable dan `DOCKERHUB_TOKEN` secret belum diset di GitHub repository. Listing pada database adalah data demonstrasi, bukan listing bisnis nyata.
- **Langkah berikutnya:** masukkan DockerHub username sebagai Actions variable dan PAT sebagai Actions secret; jalankan workflow publish setelah PR SPEC-010 disetujui dan merge.

### 2026-12-17 — Seed database Compose lokal

- **Perubahan aktual dan area/file terdampak:** guard `seed_demo` mengenali hostname service Compose `db` hanya ketika `KOSTARA_ENV=development`; dokumentasi README menjelaskan aturan ini.
- **Validasi:** Ruff lulus; pytest API 9/9 lulus. `docker compose --profile tools run --rm migrate` memastikan schema; `docker compose run --rm -e KOSTARA_ENV=development api python -m app.seed_demo` menambahkan empat listing. Seed kedua melaporkan 0 listing baru. `GET /api/properties` melalui Compose mengembalikan total 4, seluruhnya `is_demo=true`; browser `http://127.0.0.1:8080/` menampilkan empat kartu berlabel “Contoh data”.
- **Risiko, gap, atau known issue:** seed yang dibuat hanya data demonstrasi lokal, bukan listing bisnis aktual. Compose stack berjalan dengan host port 18000/18080 karena port API 8000 sedang dipakai proses lain saat itu.

### 2026-12-17 — GitHub Actions dan publish DockerHub

- **Task / commit / PR:** branch `spec/SPEC-010-public-discovery`; commit workflow telah tersinkron dengan `origin`.
- **Implementer / reviewer:** GitHub Copilot / klien mengonfirmasi hasil workflow.
- **Spec version dan acceptance criteria:** SPEC-010 versi 1.1; kriteria build/publish container ditandai selesai.
- **Perubahan aktual dan area/file terdampak:** Tidak ada perubahan kode pada entri ini; pencatatan hasil workflow CI dan DockerHub.
- **Keputusan atau perubahan scope:** Klien mengonfirmasi kedua workflow GitHub Actions berhasil dengan username DockerHub `rakhafr`.
- **Validasi:** CI dan workflow container images dilaporkan sukses oleh klien.
- **Risiko, gap, atau known issue:** SPEC-010 keseluruhan tetap `In progress`; kriteria fungsi pencarian, validasi filter, states, dan aksesibilitas masih perlu ditinjau sebelum status `Verified`.
- **Langkah berikutnya:** lanjutkan review acceptance criteria publik dan UAT; setelah sisanya terverifikasi, perbarui status spec.

### 2026-12-17 — Validasi deployment browser dan retry

- **Perubahan aktual dan area/file terdampak:** validasi deployment pada `http://192.168.1.19:8080` menunjukkan empat listing demo berlabel, seluruh foto utama termuat, filter area + kata kunci menghasilkan satu listing yang sesuai, detail menampilkan kamar/fasilitas dan badge demo, empty state/reset bekerja, sort harga terendah tersusun benar, serta viewport 390px/320px tidak overflow.
- **Validasi:** endpoint live menolak rentang tanpa periode, rentang terbalik, limit melebihi 24, dan facility ID tidak dikenal dengan `422`; detail ID tidak tersedia menghasilkan `404`. Keyboard Tab mencapai skip link pertama. Pada simulasi error `503`, deployment menampilkan error alert tetapi tombol retry tidak mengirim request baru.
- **Perubahan perbaikan:** source `apps/web/src/App.tsx` memasukkan `reloadKey` ke dependency fetch effect; regression test baru memastikan request pertama gagal dan tombol retry mengirim ulang lalu menampilkan listing. Frontend typecheck dan 5/5 tes lulus.
- **Risiko, gap, atau known issue:** tool call untuk rebuild/recreate container web dibatalkan, sehingga deployment remote masih memakai image lama dan belum menerima retry fix. Uji keyboard baru memeriksa urutan fokus awal, belum audit aksesibilitas lengkap. SPEC-010 tetap `In progress`.
- **Langkah berikutnya:** rebuild/push image web dan recreate deployment setelah persetujuan; ulangi error/retry di live container, lalu selesaikan audit keyboard/reduced-motion sebelum menandai criteria terkait `Verified`.

### 2026-12-17 — Image terbaru aktif dan retry live terverifikasi

- **Perubahan aktual dan area/file terdampak:** klien mengonfirmasi container `rakhafr/kostara-web:latest` baru dijalankan; browser menerima bundle frontend baru (`index-D2IQxYu1.js`).
- **Validasi:** pada deployment live, request listing pertama disimulasikan `503`; UI menampilkan alert error. Setelah simulasi dilepas dan tombol `Coba lagi` ditekan, request ulang berhasil dan empat kartu listing muncul kembali.
- **Risiko, gap, atau known issue:** image yang diperbarui telah mengatasi retry di deployment; audit aksesibilitas penuh/keyboard lanjutan masih belum dilakukan.

### 2026-12-17 — Verifikasi akhir acceptance criteria

- **Spec version dan status:** SPEC-010 versi 1.2; status `Verified`.
- **Validasi API:** Ruff lulus; pytest 10/10 lulus termasuk approved-only, detail non-approved 404, kata kunci nama/area/fasilitas, filter AND, isolasi periode harga, invalid query 422, dan pagination/sort deterministik; migration head `0002_public_discovery`.
- **Validasi UI:** lint/typecheck lulus; Vitest 9/9 lulus termasuk loading, filter area/kata kunci, periode harga + beberapa facility IDs, detail, empty/reset, retry recovery, dan query tetap saat pindah halaman; production build lulus; npm audit 0 vulnerabilities.
- **Validasi browser/current build:** empat listing dan semua foto dengan alt text tampil serta berlabel demo; filter dan sort bekerja; detail bisa dibuka dengan Enter dan ditutup dengan Escape; skip link fokus pertama, outline fokus terlihat, reduced-motion menurunkan animation/transition duration, viewport 390px/320px tidak overflow. Pasangan teks sekunder yang diaudit memiliki kontras minimal 4.53:1.
- **Validasi container/CI:** API dan web Docker images berhasil dibangun; runtime `DATABASE_URL`, `PORT`, dan `API_UPSTREAM` dioverride tanpa rebuild; Compose migration dan API proxy health sukses; klien mengonfirmasi dua workflow GitHub Actions publish/build berhasil dengan DockerHub username `rakhafr`.
- **Risiko, gap, atau known issue:** host deployment `192.168.1.19` terakhir dilihat memakai bundle sebelum penambahan Escape fallback dan penyesuaian kontras terakhir; image local terkini sudah dibangun dan diuji. Pull/recreate final image tetap diperlukan agar host menampilkan refinement terakhir.
- **Langkah berikutnya:** SPEC-010 selesai diverifikasi; setelah image final dipublikasikan, host dapat diperbarui tanpa perubahan acceptance criteria.

### 2026-12-23 — Desain ulang halaman awal (amendment v1.3)

- **Perubahan:** hero, panel pencarian, kartu listing, dialog detail, bagian cara kerja, ajakan pemilik, dan footer didesain ulang. Judul kartu menjadi tombol yang mencakup seluruh kartu agar isi kartu terbaca pembaca layar.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx}`.
- **Keputusan:** memakai frontend-design dan prinsip tasteskill. Halaman ini alat pencarian, sehingga ketentuan jumlah bagian untuk landing page dan generator gaya tasteskill tidak dipakai.
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228. Data tiruan pada 1366, 900, 390, dan 320px: tidak ada overflow horizontal dan axe tidak melaporkan pelanggaran. Dashboard pemilik ikut diperiksa ulang karena memakai komponen yang sama.
- **Batasan/risiko:** belum di-deploy atau diuji pada perangkat nyata. Foto asli dari penyimpanan belum dicoba pada desain baru; pemeriksaan memakai gambar pengganti.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Perbaikan navigasi header (amendment v1.3)

- **Masalah:** owner/admin yang menjelajahi halaman awal dipindahkan ke dashboard saat memakai tautan "Jelajahi kos", "Cara kerja", logo, atau tautan lompat, karena penanda jelajah hilang pada navigasi tersebut.
- **Perubahan:** dua tautan header dihapus atas masukan klien; logo mempertahankan penanda jelajah dan tautan lompat memindahkan fokus langsung ke hasil pencarian.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx}` dan `apps/web/e2e/role-dashboards.spec.ts`.
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus, termasuk logo dan tautan lompat saat login sebagai owner. Pada 1366, 390, dan 320px tidak ada overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Penggabungan desain halaman awal (amendment v1.4)

- **Perubahan:** atas pilihan klien, hero dan panel pencarian kembali ke desain awal, sedangkan daftar kos dan bagian di bawahnya tetap memakai desain baru. Ukuran teks kecil dinaikkan, lebar disamakan dengan bagian bawah, dan label sudut yang tertutup panel pencarian tidak dikembalikan.
- **Dialog detail:** listing tanpa foto menampilkan ilustrasi yang sama dengan kartunya.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx}` dan `apps/web/e2e/role-dashboards.spec.ts`.
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus. Pada 1366, 900, 390, dan 320px tidak ada overflow horizontal dan axe tidak melaporkan pelanggaran; dialog tanpa foto diperiksa pada 1366, 390, dan 320px.
- **Batasan/risiko:** foto hero dimuat dari Unsplash, sehingga perlu koneksi internet; tanpa itu hero tampil dengan latar hijau.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Penerimaan klien (v1.4)

- Klien menyatakan penyesuaian dan redesign sudah cukup dan meminta fitur berikutnya; amendment desain halaman awal ditandai `Verified` dengan bukti tes pada entri di atas.

### 2026-12-27 — Kontrol bertema dan perapian ponsel (amendment v1.5)

- **Branch:** `spec/SPEC-010-ui-polish`; mencakup halaman publik serta dashboard SPEC-030, 040, 050, dan 080.
- **Kontrol bawaan yang diganti:** empat dropdown (`Select.tsx`, dapat dipakai dengan keyboard), pesan validasi (`fieldErrors.ts`, berbahasa Indonesia), pemilih foto, radio, panah angka, warna isi otomatis, scrollbar, seleksi teks, sudut textarea, dan ikon tab.
- **Ponsel:** tombol Dashboard tidak lagi dua baris; menu admin berdampingan; nama panjang dipotong tanpa mendorong tombol Keluar; area sentuh kolom harga menjadi 44px; kolom form 16px agar iPhone tidak memperbesar halaman.
- **Area/file:** `apps/web/index.html`, `apps/web/src/{App.tsx,Select.tsx,fieldErrors.ts,favicon.svg,Discovery.css,App.test.tsx}`, `apps/web/e2e/owner-listings.spec.ts`.
- **Validasi:** `npm test` 25 tes lulus; `npm run build` lulus; Playwright E2E 5 tes lulus. Data tiruan, 19 keadaan halaman pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** Safari/iPhone dan Firefox; pemeriksaan memakai Chromium.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Pop-up masuk disamakan (amendment v1.6)

- **Perubahan:** pop-up masuk dan daftar di beranda memakai panel form dan ilustrasi yang sama dengan halaman masuk. Di layar sampai 800px hanya form yang tampil.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css}`.
- **Validasi:** `npm test` 28 tes, `npm run build`, dan Playwright E2E 6 tes lulus. Pop-up masuk dan daftar pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Menu akun di header beranda (amendment v1.7)

- **Perubahan:** pengguna yang sudah masuk melihat satu ikon akun. Menunya berisi nama, email, dashboard sesuai role, Akun saya, dan Keluar; tertutup dengan Escape atau klik di luar. Pop-up akun lama dihapus. Tombol "Saya pemilik kos" tidak tampil untuk pencari karena sebelumnya hanya membuka pop-up itu.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx}`, `apps/web/e2e/{identity-access,role-dashboards}.spec.ts`.
- **Validasi:** `npm test` 28 tes, `npm run build`, dan Playwright E2E 6 tes lulus. Menu terbuka pada 1366, 900, 390, dan 320px: tanpa overflow horizontal, axe pada header tidak melaporkan pelanggaran, dan dapat dipakai dengan keyboard.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Satu tombol Masuk di header (amendment v1.8)

- **Perubahan:** tombol "Pasang listing" di header dihapus. Pendaftaran pemilik tetap tersedia lewat tab Daftar dan tombol "Saya pemilik kos".
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx}`.
- **Validasi:** `npm test` 28 tes, `npm run build`, dan Playwright E2E 6 tes lulus. Header pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Penerimaan klien (v1.5–1.8)

- Klien menyatakan perapian ponsel, pop-up masuk, menu akun, dan tombol "Masuk" tunggal sudah cocok dan sesuai; keempat amendment ditandai diterima dengan bukti tes pada entri di atas.
- **Belum diuji:** Safari, Firefox, dan ponsel fisik.

### 2026-12-27 — Rentang harga pada kartu (amendment v1.10)

- **Laporan klien:** filter harga minimal Rp1.000.000 menampilkan kos seharga Rp123.123.
- **Penyebab:** filter bekerja sesuai aturan (cukup satu tipe kamar yang cocok), tetapi kartu hanya menampilkan harga kamar termurah. Kos itu juga punya kamar Rp123.123.123.
- **Perubahan:** respons publik memuat `price_max_amount`; kartu dan dialog detail menulis "harga terendah - harga tertinggi" bila berbeda, sesuai permintaan klien. Aturan filter dan urutan tidak berubah; tanpa migration.
- **Validasi:** Ruff bersih; pytest 116, Vitest 36, build, dan Playwright E2E 6 tes lulus. Kartu dan dialog pada 1366, 900, 390, dan 320px: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** server klien; Safari, Firefox, dan ponsel fisik.
- **Status:** Implemented; menunggu review klien.
