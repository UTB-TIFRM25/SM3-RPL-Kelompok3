# Implementation Log — SPEC-040

**Spec:** [Dashboard Berdasarkan Role](../specs/SPEC-040-role-dashboards.md)
**Status:** Verified
**Implementer:** Copilot; Claude Code (v1.1, v1.3, v1.4)

## Riwayat

SPEC-040 v0.2 scope and acceptance criteria were approved. Dependencies are complete; implementation is on `spec/SPEC-040-role-dashboards`.

### 2026-12-23 — Implementasi dashboard berdasarkan role

- **Perubahan:** Menambahkan antrean owner pending yang hanya dapat dibaca admin, dengan response minimum `id`, `name`, `email`, `status` dan `Cache-Control: private, no-store`; approval memakai endpoint admin dan token CSRF yang sudah ada. UI memakai login/sesi bersama dan mengarahkan seeker ke discovery, owner ke `/owner`, serta admin ke `/admin`; workspace listing owner dipindahkan dari dialog akun. Owner pending hanya melihat status. Dashboard admin menampilkan antrean, state loading/empty/error/success, dan aksi approval. Spec, registry, API outline, roadmap, decision log, dan penomoran SPEC-050–070 diselaraskan dengan keputusan DEC-009.
- **Area/file:** `apps/api/app/main.py`, `apps/api/tests/test_auth.py`, `apps/api/tests/playwright_app.py`, `apps/web/src/{App.tsx,App.test.tsx,Discovery.css}`, `apps/web/e2e/{identity-access.spec.ts,owner-listings.spec.ts,role-dashboards.spec.ts}`, `apps/web/{playwright.config.ts,e2e/global-teardown.ts}`, serta dokumen `docs/{05-data-model.md,06-api-outline.md,08-decisions-and-open-questions.md,10-implementation-roadmap.md,specs/,implementation-logs/}`.
- **Acceptance criteria:** Kesepuluh criteria ditandai terpenuhi. API tests memeriksa anon/seeker/owner ditolak, field minimum, no-store, status approval, dan owner keluar dari antrean. UI/E2E memeriksa redirect role, restore sesi setelah reload, status owner pending/active, approval admin, error, viewport mobile 390px, dan keyboard tab/Enter.
- **Keputusan:** Tidak ada perubahan scope atau model sesi. Daftar pending dibatasi ke owner pending dan field yang disepakati; keputusan approval tetap manual oleh admin.
- **Validasi:** `cd apps/api && uv run ruff check app tests migrations` — lulus; `uv run pytest -q` — 57 tes lulus, 3 warning deprecation Alembic `path_separator`. `cd apps/web && npm test -- --run` — 20 tes lulus; `npm run build` — lulus. `npm run test:e2e` — 3 browser test lulus, termasuk owner aktif setelah reload dan alur owner pending → admin approve → owner aktif pada viewport 390px dengan navigasi keyboard. `git diff --check` — lulus.
- **Batasan/risiko:** API suite memakai SQLite, bukan PostgreSQL live. Layout diuji lewat browser viewport 390px; review manual visual pada desktop/perangkat nyata belum dilakukan. `npm ci` melaporkan dua advisori high; tidak ditelusuri dalam scope ini. Warning Alembic tidak terkait perubahan SPEC-040.
- **Status/berikutnya:** Seluruh acceptance criteria memiliki bukti tes; implementasi `Implemented`, bukan `Verified`. Menunggu review kode/QA sebelum status Verified.

### 2026-12-23 — Verifikasi dan review QA

- **Review:** Menelusuri perubahan UI routing/session, owner workspace, dashboard admin, endpoint antrean/approval, kontrol akses server, response fields/cache headers, dan fixture E2E terisolasi. Tidak ditemukan bug blocker/critical atau perubahan yang menyimpang dari scope.
- **Validasi ulang:** `cd apps/api && uv run ruff check app tests migrations` — lulus; `uv run pytest -q` — 57 tes lulus dengan 3 warning deprecation Alembic. `cd apps/web && npm test -- --run` — 20 tes lulus; `npm run build` — lulus. `npm run test:e2e` — 3 tes browser lulus. `git diff --check` — lulus.
- **Batasan yang belum diperiksa:** Tes API menggunakan SQLite, bukan PostgreSQL live. Tidak dilakukan review visual manual pada desktop/perangkat nyata; browser test mencakup viewport default desktop, viewport 390px, dan keyboard. Dua advisori high dari `npm ci` yang tercatat sebelumnya tidak dianalisis karena di luar scope verifikasi SPEC-040.
- **Status:** Acceptance criteria dan bukti validasi diperiksa; SPEC-040 ditetapkan `Verified`.

### 2026-12-23 — Perbaikan tata letak dialog akun

- **Perubahan:** Tombol logout pada dialog akun kini selebar tautan dashboard dan memiliki jarak visual yang konsisten; E2E memeriksa lebar dan jarak kedua tombol pada viewport mobile.
- **Validasi:** `cd apps/web && npx playwright test e2e/role-dashboards.spec.ts` — 1 tes lulus; `npm run build` — lulus; `git diff --check` — lulus.
- **Status:** Perbaikan UI pada scope SPEC-040; acceptance criteria tetap terpenuhi.

### 2026-12-23 — Usulan penolakan dan pengajuan ulang owner

- **Perubahan spec:** Amendment v0.7 merinci status `rejected`, alasan opsional (maks. 500 karakter) yang terlihat owner, perubahan nama/email sebelum pengajuan ulang, konfirmasi password saat mengganti email tanpa verifikasi alamat baru, dan penghapusan alasan saat pengajuan ulang tanpa menyimpan riwayat. Baseline dashboard v0.5 tetap memiliki bukti verifikasi.
- **Keputusan:** Klien menyetujui amendment v0.7; email duplikat ditolak, password tetap, perubahan nama/email minimal satu field diwajibkan sebelum pengajuan ulang, dan alasan lama dihapus tanpa riwayat. Klien memilih alur atomik satu aksi tanpa snapshot profil sementara.
- **Implementasi/validasi:** Belum ada perubahan kode produk untuk amendment dan belum ada tes; implementasi dimulai setelah scope ini.

### 2026-12-23 — Implementasi penolakan dan pengajuan ulang owner

- **Perubahan:** Menambahkan status `rejected` dan alasan nullable maksimal 500 karakter melalui migration `0005_owner_rejection`; admin dapat menolak owner pending dengan CSRF, dan owner rejected dapat melihat alasan serta mengubah nama/email dan mengajukan ulang secara atomik. Resubmit memeriksa password saat email berubah, konflik email, dan minimal satu perubahan; endpoint lama `PATCH /users/me` menolak perubahan oleh owner rejected. Response admin/resubmit diberi `Cache-Control: private, no-store`. UI admin menambahkan aksi penolakan dan UI owner rejected menyediakan form pengajuan ulang; tombol logout diselaraskan dengan tombol dashboard.
- **Area/file:** `apps/api/app/{auth.py,db/models.py,main.py}`, `apps/api/migrations/versions/0005_owner_rejection.py`, API/migration/E2E fixtures, `apps/web/src/{App.tsx,Discovery.css}`, E2E dashboard, serta dokumen `SPEC-020`, `SPEC-040`, API outline, data model, decision log, dan implementation log.
- **Acceptance criteria:** Kriteria amendment SPEC-040 untuk penolakan, alasan opsional, kontrol akses/CSRF, login owner rejected, validasi resubmit atomik dan email, serta layout tombol telah diuji. Dokumentasi API menyatakan endpoint resubmit yang benar.
- **Keputusan:** Mengikuti amendment v0.7 yang disetujui; alasan dihapus saat resubmit dan tidak disimpan sebagai riwayat. Tidak melakukan deployment atau menjalankan migration pada server pengguna.
- **Validasi:** `cd apps/api && uv run ruff check app tests migrations` — lulus; `uv run pytest -q` — 59 tes lulus, 3 warning deprecation Alembic `path_separator`. `cd apps/web && npm test -- --run` — 20 tes lulus; `npm run build` — lulus; `npm run test:e2e` — 4 tes lulus (termasuk reject/resubmit dan layout); `git diff --check` — lulus.
- **Batasan/risiko:** Tes API dan browser memakai SQLite terisolasi, bukan PostgreSQL live. Migration belum dijalankan pada server Kostara, sehingga deploy membutuhkan image terbaru dan upgrade database. Review visual manual pada perangkat nyata tidak dilakukan.
- **Status:** SPEC-040 `Verified` berdasarkan bukti tes dan review QA sebelumnya; perubahan amendment telah melewati validasi ulang di atas.

### 2026-12-23 — Tata letak dashboard admin (amendment v1.1)

- **Perubahan:** `/admin` kini memakai sidebar menu, headbar, dan konten selebar halaman; menu menampilkan jumlah owner pending. Link "Jelajahi kos" pada dashboard owner/admin sebelumnya selalu dialihkan kembali ke dashboard; kini membuka discovery.
- **Area/file:** `apps/web/src/{App.tsx,App.test.tsx,Discovery.css}` dan spec SPEC-040.
- **Validasi:** `npm test` — 21 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228 (bukan versi bawaan Playwright terpasang). Screenshot 1366px, 900px, dan 390px dengan data tiruan: tidak ada overflow horizontal.
- **Batasan/risiko:** Belum di-deploy dan belum diuji pada perangkat nyata. Dashboard owner masih memakai tata letak lama. axe masih melaporkan `label-content-name-mismatch` pada logo, sama seperti halaman lain.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Penyelarasan dokumentasi

- **Perubahan:** README, dokumen 01–10, spec registry, SPEC-020/030/040/050/060, dan indeks log diselaraskan dengan kode dan deployment saat ini. Tidak ada perubahan kode atau acceptance criteria. Usulan yang belum disetujui klien ditandai sebagai usulan.
- **Kondisi:** commit `006c1fb` sudah di-push ke `spec/SPEC-040-admin-layout`, belum merge ke `main`; deployment uji masih memakai bundle sebelum v1.1.

### 2026-12-23 — "Jelajahi kos" dipindah ke headbar

- **Perubahan:** atas permintaan klien, link "Jelajahi kos" pada dashboard admin berada di headbar; sidebar hanya memuat menu pengelolaan.
- **Validasi:** `npm test` — 21 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228; screenshot 1366px, 900px, dan 390px tanpa overflow horizontal.
- **Status:** Implemented; menunggu review klien, belum di-deploy.

### 2026-12-23 — Alasan penolakan lewat pop-up

- **Perubahan:** atas permintaan klien, baris akun pending hanya berisi tombol "Setujui" dan "Tolak"; alasan (opsional) diisi pada pop-up setelah "Tolak" ditekan. API tidak berubah.
- **Area/file:** `apps/web/src/{App.tsx,App.test.tsx,Discovery.css}`, `apps/web/e2e/role-dashboards.spec.ts`, dan spec SPEC-040.
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228, termasuk fokus awal, Escape, dan konfirmasi penolakan. Screenshot 1366px dan 390px diperiksa.
- **Status:** Implemented; menunggu review klien, belum di-deploy.

### 2026-12-23 — Perapian tombol "Masuk" dan verifikasi v1.1

- **Perubahan:** tombol "Masuk" pada panel sesi/login dashboard diberi jarak dan lebar minimum (`apps/web/src/Discovery.css`).
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228. Tampilan panel error sesi dan panel login diperiksa lewat screenshot.
- **Review:** klien meninjau dashboard admin pada deployment uji (bundle dengan sidebar dan pop-up penolakan) dan menyatakan tidak ada masalah.
- **Batasan:** E2E memakai SQLite terisolasi, bukan PostgreSQL. Perapian tombol "Masuk" belum di-deploy saat entri ini ditulis.
- **Status:** SPEC-040 v1.1 `Verified`.

### 2026-12-23 — Desain ulang dashboard admin (amendment v1.3)

- **Perubahan:** banner rumah kos dengan jendela menyala sesuai jumlah pengajuan, antrean dan tombol keputusan yang lebih jelas, panduan akibat keputusan, tombol "Muat ulang", sidebar terang, serta identitas akun pada pop-up penolakan. Tidak ada perubahan API.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx,test-setup.ts}`.
- **Keputusan:** memakai panduan frontend-design dan prinsip tasteskill yang relevan. Komponen dan gate tasteskill tidak dipakai karena ditujukan untuk halaman pemasaran. Ilustrasi berupa SVG di kode, tanpa dependensi atau aset baru.
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228. Dengan data tiruan pada 1366, 900, 390, dan 320px: tidak ada overflow horizontal dan axe tidak melaporkan pelanggaran, termasuk pada pop-up dan kondisi kosong.
- **Batasan/risiko:** belum di-deploy atau diuji pada perangkat nyata. Dashboard owner masih memakai desain lama.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Desain ulang dashboard pemilik (amendment v1.4)

- **Perubahan:** dashboard pemilik memakai kerangka yang sama dengan admin; daftar listing menampilkan bangunan sesuai kamar; pengelolaan dibagi menjadi Info kos, Kamar, dan Foto dengan daftar kesiapan; arsip meminta konfirmasi. Class CSS bersama `admin-*` diganti menjadi `dash-*`. Tidak ada perubahan API.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css,App.test.tsx}` dan `apps/web/e2e/owner-listings.spec.ts`.
- **Keputusan:** memakai frontend-design dan bagian dashboard dari tasteskill 2.6. Generator gaya tasteskill tidak dijalankan karena identitas visual mengikuti v1.3.
- **Validasi:** `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228. Data tiruan pada 1366, 900, 390, dan 320px: tidak ada overflow horizontal dan axe tidak melaporkan pelanggaran, termasuk foto, arsip, listing kosong, serta akun pending/rejected.
- **Batasan/risiko:** belum di-deploy atau diuji pada perangkat nyata. Memuat ulang halaman saat mengelola listing kembali ke daftar, sama seperti sebelumnya. Pesan error API masih berbahasa Inggris.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Penerimaan klien (v1.4)

- Klien menyatakan penyesuaian dan redesign sudah cukup dan meminta fitur berikutnya; amendment desain dashboard ditandai `Verified` dengan bukti tes pada entri di atas.

### 2026-12-27 — Sidebar tertutup di layar kecil (amendment v1.6)

- **Perubahan:** pada layar ≤800px menu dua kolom diganti tombol menu yang membuka sidebar. Memakai `<dialog>` bawaan browser, sehingga fokus dan Escape ditangani browser.
- **Area/file:** `apps/web/src/{App.tsx,Discovery.css}`, `apps/web/e2e/{role-dashboards,user-management}.spec.ts`.
- **Validasi:** `npm test` 29 tes, `npm run build`, dan Playwright E2E 6 tes lulus. Menu tertutup pada 1366, 900, 800, 390, dan 320px serta terbuka pada 800, 390, dan 320px untuk ketiga role: tanpa overflow horizontal dan axe tidak melaporkan pelanggaran.
- **Belum diuji:** Safari, Firefox, dan ponsel fisik.
- **Status:** Implemented; menunggu review klien.

### 2026-12-27 — Diagram alur dilengkapi

- **Perubahan:** `docs/09-uml-diagrams.md` ditambah state diagram listing dan akun serta sequence Kelola user, termasuk alur persetujuan akun pemilik. Diagram login, moderasi, kelola listing, dan class diperbaiki agar sesuai kode. Tidak ada perubahan kode.
- **Validasi:** semua diagram berhasil dirender dengan Mermaid 11; perubahan status dicocokkan dengan `apps/api/app/main.py`.
