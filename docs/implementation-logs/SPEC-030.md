# Implementation Log — SPEC-030

**Spec:** [Pengelolaan Listing Pemilik](../specs/SPEC-030-owner-listings.md)
**Status:** Verified
**Implementer:** Copilot

## Riwayat

### 2026-12-17 — Implementasi owner listing

- **Perubahan:** Menambahkan inventaris per kamar fisik dan tipe harga, migrasi deterministik dari kamar agregat (termasuk fallback `Legacy` tanpa unit), endpoint CRUD/authorization owner, submit review, filter dan sorting harga period-safe, pembatasan alamat, audit metadata, serta foto privat B2 dengan validasi Pillow dan URL sementara untuk listing approved. UI pemilik mendukung editor listing, tipe/kamar, upload foto, status, dan pesan validasi.
- **Area/file:** `apps/api/app/{db/models.py,main.py,schemas.py,seed_demo.py,storage.py,photo_validation.py}`, `apps/api/migrations/versions/0004_owner_listings.py`, `apps/api/tests/{test_health.py,test_owner_listings.py,test_owner_migration.py}`, `apps/api/{pyproject.toml,uv.lock}`, `apps/web/src/{App.tsx,App.test.tsx,Discovery.css}`, serta kontrak `docs/05-data-model.md`, `docs/06-api-outline.md`, `docs/08-decisions-and-open-questions.md`.
- **Acceptance criteria:** Cakupan test API menguji migrasi, ownership, harga/periode, privasi alamat, transisi review, inventaris/ketersediaan, audit, validasi foto, serta provider storage dengan mock. Test UI mencakup alur create/edit/upload dan mempertahankan input pada validasi.
- **Keputusan:** Implementasi mengikuti SPEC-030 v0.3; Pillow dan boto3 digunakan sesuai persetujuan klien. Credential B2 hanya melalui environment. Audit memakai `RESTRICT` pada listing agar penghapusan cascade tidak menghapus metadata audit; belum ada endpoint hapus listing.
- **Validasi:** `cd apps/api && uv run ruff check app tests migrations` — lulus; `cd apps/api && TMPDIR="$PWD/../../.test-tmp" uv run pytest -q` — 29 lulus (2 warning deprecation Alembic); `cd apps/web && npm test -- --run` — 13 lulus; `cd apps/web && npm run build` — lulus setelah memperbaiki narrowing tipe pada test (run pertama gagal TypeScript); `cd apps/web && TMPDIR="$PWD/../../.test-tmp" npm run test:e2e` — 1 lulus.
- **Gap/risiko:** E2E yang tersedia hanya mencakup autentikasi, belum alur owner listing. B2 diuji dengan mock, bukan kredensial/service live. Belum diuji terhadap database produksi; deployment perlu mengonfigurasi environment B2.
- **Langkah berikutnya:** Review acceptance criteria dan tambahkan E2E owner-flow bila test harness siap. Jangan ubah status spec menjadi `Verified` sebelum review.

### 2026-12-17 — Tindak lanjut SPEC-030 v0.4

- **Perubahan:** Mengikuti DEC-007: URL foto legacy tetap hanya sebagai metadata migrasi; endpoint publik tidak mengirim URL tersebut dan memilih foto B2 bila tersedia, API owner hanya menandai foto legacy untuk diunggah ulang, dan UI menampilkan petunjuk tersebut. Upload foto mengunci row listing sebelum menghitung jumlah final dan menyimpan metadata, agar batas 10 foto terserialisasi di PostgreSQL. Kegagalan put, cleanup, simpan metadata, dan delete B2 dicatat secara eksplisit hanya dengan jenis error, tanpa detail credential.
- **Area/file:** `apps/api/app/main.py`, `apps/api/tests/test_owner_listings.py`, `apps/web/src/App.test.tsx`, `docs/specs/SPEC-030-owner-listings.md`, dan log ini.
- **Acceptance criteria terkait:** Penanganan foto legacy; batas 10 foto saat upload; penolakan file/storage failure; owner mengetahui foto yang perlu diunggah ulang tanpa URL eksternal dipaparkan.
- **Validasi:** `cd apps/api && uv run ruff check app tests migrations && TMPDIR="$PWD/../../.test-tmp" uv run pytest -q` — lulus, 29 test (2 warning deprecation Alembic). Test memastikan query upload mengeluarkan `FOR UPDATE` pada PostgreSQL dan memeriksa log aman untuk kegagalan put/cleanup/delete. `cd apps/web && npm test -- --run && npm run build` — lulus, 14 test dan build. `cd apps/web && TMPDIR="$PWD/../../.test-tmp" npm run test:e2e` — lulus, 1 test autentikasi.
- **Gap/risiko:** Belum ada uji konkurensi terhadap server PostgreSQL nyata; test memverifikasi jalur row-lock dan kompilasi SQL `FOR UPDATE`, sedangkan test suite API memakai SQLite yang mengabaikan row lock. E2E yang tersedia tetap hanya mencakup autentikasi, belum owner-flow. B2 tetap diuji dengan mock, bukan service live.
- **Langkah berikutnya:** Tambahkan/ jalankan owner-flow E2E dan uji konkurensi PostgreSQL sebelum review akhir. Status tidak diubah menjadi `Verified`.

### 2026-12-23 — Validasi pada PostgreSQL deployment

- **Perubahan/validasi:** Dengan izin klien bahwa database bersifat disposable, migration `0003_identity_access -> 0004_owner_listings` dijalankan pada PostgreSQL yang disediakan klien.
- **Bukti:** `cd apps/api && DATABASE_URL=<configured privately> uv run alembic current` melaporkan `0004_owner_listings (head)`; `uv run alembic check` melaporkan tidak ada operasi upgrade baru; smoke test API pada koneksi yang sama mendapatkan `/health` 200 dan `GET /properties` 200 dengan 4 listing.
- **Batasan:** Ini bukan full test suite berbasis PostgreSQL; test suite aplikasi menggunakan SQLite. Tidak ada uji owner-write atau uji konkurensi PostgreSQL nyata dalam validasi ini. Kredensial tidak dicatat.
- **Status/berikutnya:** SPEC-030 tetap `Implemented`, belum `Verified`; owner-flow E2E dan uji konkurensi PostgreSQL masih pending.

### 2026-12-23 — Bukti coverage acceptance criteria dan owner-flow E2E

- **Perubahan:** Menambah test batas ownership nested, dashboard owner aktif/status, validasi field dan review, audit metadata, sorting/filter harga lintas tipe, privasi alamat, serta perubahan approved menjadi pending untuk konten/harga/foto. Menambah E2E browser nyata untuk membuat draft, mengedit, mengunggah PNG, menerima validasi submit yang dapat diperbaiki tanpa kehilangan input, menambahkan unit, lalu submit dan memeriksa listing pending tersembunyi dari publik. E2E memakai file SQLite terisolasi, owner aktif yang di-seed hanya oleh modul test yang menolak DB selain file E2E tersebut, dan adapter foto memory; tidak menambah route produksi.
- **Area/file:** `apps/api/tests/{test_health.py,test_owner_listings.py,playwright_app.py}`, `apps/web/e2e/owner-listings.spec.ts`, `apps/web/{playwright.config.ts,e2e/global-teardown.ts}`, dan log ini.
- **Validasi aktual:**
  - `cd apps/api && uv run ruff check app tests migrations && TMPDIR="$PWD/../../.test-tmp" uv run pytest -q` — Ruff lulus; 32 test lulus, 2 warning deprecation Alembic tentang `path_separator`.
  - `cd apps/web && npm test -- --run && npm run build` — 14 test lulus; build TypeScript/Vite lulus.
  - `cd apps/web && npm run test:e2e` — 2 browser test lulus (identity access dan owner listing flow); migration E2E memakai SQLite file terisolasi dan test teardown menghapus DB beserta sidecar yang dikenal.
- **Cakupan evidence per acceptance criterion:**

  | AC | Bukti test/file | Gap atau batasan |
  |---|---|---|
  | 1. Dashboard hanya menampilkan listing milik owner aktif dan status/transisi terbaca. | `test_owner_dashboard_is_active_account_scoped_and_displays_transitions`, `test_owner_crud_is_scoped_and_inventory_does_not_trigger_review` (`apps/api/tests/test_owner_listings.py`); owner dashboard/status di `apps/web/e2e/owner-listings.spec.ts`. | Tidak ada gap untuk API/dashboard yang diuji; akun disabled ditolak. |
  | 2. Create/update dan submit memvalidasi field/type/harga/unit; error mempertahankan input yang dapat diperbaiki. | `test_owner_crud_is_scoped_and_inventory_does_not_trigger_review`; unit test `creates, edits, uploads, and submits an owner listing without losing invalid input` (`apps/web/src/App.test.tsx`); `owner-listings.spec.ts`. | Tidak menguji setiap kombinasi field kosong di browser; API menguji nama/area, daftar tipe kosong, harga negatif, submit tanpa tipe/unit. |
  | 3. Ownership server-side untuk properti, tipe kamar, kamar, dan foto. | `test_owner_crud_is_scoped_and_inventory_does_not_trigger_review`, `test_nested_resources_cannot_cross_owner_property_boundaries` (`apps/api/tests/test_owner_listings.py`). | Uji ownership memakai SQLite dan adapter memory. |
  | 4. Migration deterministik, backfill, dan Legacy tanpa unit. | `test_legacy_aggregates_backfill_to_deterministic_physical_units` (`apps/api/tests/test_owner_migration.py`); pemeriksaan migration PostgreSQL disposable tercatat pada entri log 2026-12-23 sebelumnya. | Test backfill otomatis dijalankan pada SQLite; tidak menjalankan ulang suite migration pada PostgreSQL. |
  | 5. Harga per tipe/periode; filter/sort harga cocok, perlu periode, tie/dedup. | `test_public_list_filters_approved_properties_by_period_area_and_all_facilities`, `test_public_search_sorts_and_paginates_deterministically`, `test_price_filters_and_sort_use_matching_room_type_prices_once` (`apps/api/tests/test_health.py`). | Tidak membandingkan atau mengonversi harga antarperiode; coverage mengikuti pemisahan periode pada kontrak. |
  | 6. Daftar hanya area; alamat detail hanya untuk akun aktif dengan no-store. | `test_photo_validation_storage_failures_and_approved_read_urls` (`apps/api/tests/test_owner_listings.py`); `test_public_detail_hides_non_approved_and_facilities_only_include_public_catalog` (`apps/api/tests/test_health.py`). | Anonymous, akun aktif, dan akun disabled diuji; respons owner/dashboard memakai private no-store. |
  | 7. Validasi Pillow format/MIME/ekstensi, limit ukuran, dan storage failure tanpa asset publik. | `test_photo_validation_decodes_supported_formats`, `test_photo_validation_rejects_mime_content_mismatch`, `test_photo_validation_storage_failures_and_approved_read_urls`. | Batas lebih dari 10 MB ditolak; tidak membuat file tepat 10 MB valid yang lolos decode. |
  | 8. B2 private object dan URL baca sementara; URL hanya saat approved dan tanpa credential. | `test_b2_storage_uses_private_objects_and_temporary_signed_reads`; `test_photo_validation_storage_failures_and_approved_read_urls`. | B2 live tidak diuji karena credential/service tidak tersedia; kontrak adapter dan API diuji dengan mock, bukan integrasi provider nyata. |
  | 9. URL legacy tetap metadata, tidak keluar lewat API; owner tahu perlu unggah ulang. | `test_legacy_aggregates_backfill_to_deterministic_physical_units`, `test_photo_validation_storage_failures_and_approved_read_urls` (`apps/api/tests`); unit test `marks legacy owner photos for re-upload` (`apps/web/src/App.test.tsx`). | Tidak ada gap yang teridentifikasi pada payload API/UI yang diuji. |
  | 10. Edit approved masuk pending dan hilang dari publik; perubahan inventaris tidak memicu review. | `test_owner_crud_is_scoped_and_inventory_does_not_trigger_review`, `test_photo_validation_storage_failures_and_approved_read_urls`. | Perilaku re-approval/publikasi kembali **blocked oleh SPEC-040**; tidak ada approval endpoint/flow yang ditambahkan atau diuji. Bukti hanya mencakup approved→pending dan penyembunyian. |
  | 11. Submit review mengubah status dan pending listing tersembunyi. | `test_owner_crud_is_scoped_and_inventory_does_not_trigger_review` (`apps/api/tests/test_owner_listings.py`); `owner-listings.spec.ts` memverifikasi status UI dan daftar publik. | Approval/admin moderation tidak termasuk SPEC-030. |
  | 12. Audit memuat aktor, listing, action, waktu, nama field tanpa nilai/rahasia. | Audit assertion dalam `test_owner_crud_is_scoped_and_inventory_does_not_trigger_review`. | Retensi event tetap mengikuti SPEC-040; test tidak menguji kebijakan retensi. |

- **Batasan yang belum diverifikasi:** Tidak ada live B2 atau uji konkurensi PostgreSQL. Tidak menjalankan developer suite pada PostgreSQL klien; suite API memakai SQLite. Kriteria visibilitas setelah approval menunggu keputusan/implementasi SPEC-040.
- **Status/berikutnya:** SPEC-030 tetap `Implemented`, bukan `Verified`. Minta reviewer menilai bukti dan blocker SPEC-040 sebelum mengubah status.

### 2026-12-23 — Bukti tambahan PostgreSQL

- **Validasi migration:** Pada PostgreSQL disposable, Alembic mencapai revision `0004_owner_listings` (head); `alembic check` tidak menemukan drift.
- **Smoke test:** `/health` dan `/properties` merespons 200; daftar publik berisi 4 listing. Smoke API dengan record temporer berhasil membuat properti, membaca listing, membuat kamar, mengunggah foto lewat mock storage, submit ke `pending_review` dan memastikan tidak tampil publik; akses silang owner ke kamar/foto ditolak. Setelah status listing disetujui secara manual untuk pengujian, foto mendapat URL baca bertanda tangan dan detail menerapkan perilaku alamat/cache yang diharapkan. Perubahan inventaris mempertahankan status `approved`; edit tipe kamar mengembalikan listing ke `pending_review` dan menyembunyikannya. Audit event tercatat.
- **Batas upload konkuren:** Uji terpisah dimulai dengan 9 foto lalu mengirim 2 upload bersamaan. Hasilnya satu 201 dan satu 422; jumlah akhir tetap 10 pada database dan object storage. Seluruh record pengujian dibersihkan.
- **Pembersihan:** Verifikasi setelah smoke test menunjukkan nol user/properti temporer tersisa; seluruh record uji konkuren juga dibersihkan. Informasi host, username, dan password tidak dicatat.
- **Batasan/status:** PostgreSQL smoke dan konkurensi kini memiliki bukti aktual; ini bukan full suite API berbasis PostgreSQL, dan storage tetap mock (B2 live belum diuji). Tidak menambahkan approval endpoint atau mengubah scope. SPEC-030 tetap `Implemented`, bukan `Verified`, menunggu keputusan klien atas acceptance criterion approval yang terikat SPEC-040 serta review.

### 2026-12-23 — Tindak lanjut review migrasi dan upload

- **Perubahan:** `downgrade()` migrasi `0004_owner_listings` kini menolak downgrade secara eksplisit sebelum DDL karena aggregate rooms tidak dapat merepresentasikan kembali data kamar fisik, foto legacy/storage, dan audit tanpa kehilangan informasi. Pesan error mengarahkan pemulihan dari backup atau migrasi forward. Upload foto dan kedua jalur cleanup setelah kegagalan metadata kini menjalankan operasi storage blocking lewat threadpool Starlette; logging aman, urutan penyimpanan/cleanup, dan private storage tetap sama.
- **Area/file:** `apps/api/migrations/versions/0004_owner_listings.py`, `apps/api/app/main.py`, `apps/api/tests/test_owner_migration.py`, `apps/api/tests/test_owner_listings.py`, dan spec ini.
- **Acceptance criteria terkait:** Data foto/kamar hasil migrasi dan audit tidak dihapus oleh downgrade; upload gagal tanpa meninggalkan object storage saat cleanup berhasil; penyimpanan B2 tetap privat.
- **Validasi:** `cd apps/api && uv run ruff check app tests migrations && TMPDIR="$PWD/.test-tmp" uv run pytest -q` — Ruff lulus; 34 test lulus, 3 warning deprecation Alembic tentang `path_separator`. Test migrasi meng-upgrade fixture legacy berisi kamar/foto, mencoba downgrade, dan membandingkan revision Alembic, schema, data kamar, foto, serta event audit sebelum/sesudah penolakan. Test async membuktikan `put` dan cleanup `delete` berjalan bukan di thread event loop serta cleanup menghapus object setelah kegagalan simpan metadata. Test storage failure/cleanup yang sudah ada juga tetap lulus.
- **Batasan/risiko:** Migration downgrade sengaja tidak didukung; operator harus menggunakan backup atau menyiapkan forward-fix. Validasi memakai database SQLite terisolasi, bukan PostgreSQL klien; B2 live tidak diuji. Tidak mengubah README atau mengubah status spec.
- **Status/berikutnya:** SPEC-030 tetap `Implemented`, menunggu review analyst; tidak ditandai `Verified`.

### 2026-12-23 — Perbaikan harness batas foto dan output Playwright

- **Perubahan:** Menambahkan test upload PNG valid berukuran tepat 10 MiB yang diverifikasi Pillow dan diterima endpoint. Output Playwright diarahkan ke `kostara-spec030-playwright-results` di direktori temp sistem; teardown menghapus path yang sama. Menghapus artefak hasil lama di repo.
- **Area/file:** `apps/api/tests/test_owner_listings.py`, `apps/web/playwright.config.ts`, `apps/web/e2e/global-teardown.ts`.
- **Validasi:** `cd apps/api && env -u DATABASE_URL uv run ruff check app tests migrations && env -u DATABASE_URL uv run pytest -q` — Ruff lulus; 33 test lulus, 2 warning deprecation Alembic. `cd apps/web && npm run test:e2e -- --list` menemukan 2 test; full browser E2E tidak dijalankan, sehingga teardown path baru belum diverifikasi melalui eksekusi browser. Pemeriksaan repo tidak menemukan artefak hasil Playwright.
- **Status/berikutnya:** Status SPEC-030 tetap `Implemented`, bukan `Verified`. Jalankan `npm run test:e2e` pada lingkungan yang dapat menjalankan output ke direktori temp sistem.

### 2026-12-23 — Verifikasi akhir SPEC-030 v0.5

- **Perubahan scope yang disetujui:** DEC-008 memindahkan approval dan penayangan kembali setelah approval ke SPEC-040. SPEC-030 memverifikasi re-review dan penyembunyian listing setelah edit approved, submit owner, dan perubahan inventaris tanpa re-review. Klien menerima mock B2 sebagai bukti kontrak kode; B2 live dicatat sebagai risiko deployment.
- **Review:** Review independen menemukan risiko downgrade migration yang kehilangan inventaris/audit serta pemblokiran event loop oleh operasi B2 sinkron. Perbaikan menolak downgrade `0004` sebelum DDL dan menjalankan B2 put/cleanup pada threadpool. Re-review mengonfirmasi kedua temuan telah ditutup tanpa blocker tersisa.
- **Validasi akhir:** `cd apps/api && uv run ruff check app tests migrations && uv run pytest -q` — Ruff lulus, 34 tes lulus (3 warning deprecation Alembic `path_separator`). `cd apps/web && npm test -- --run && npm run build` — 14 tes lulus dan build lulus. `cd apps/web && npm run test:e2e` — 2 browser E2E lulus, termasuk owner flow draft → edit → foto → validasi → submit; output/DB E2E berada di temp dan teardown berjalan tanpa artefak tersisa di repository.
- **Validasi PostgreSQL:** Revision `0004_owner_listings` head dan `alembic check` tanpa drift; `/health` serta `/properties` merespons 200. Smoke owner-flow dengan adapter storage mock dan record temporer lulus, termasuk ownership silang, alamat/cache, pending-hidden, re-review, serta audit. Uji konkuren setelah perubahan threadpool: pada 9 foto, dua upload simultan menghasilkan satu 201 dan satu 422; jumlah tetap 10. Semua record uji PostgreSQL dibersihkan. Full suite masih memakai SQLite.
- **Pemetaan acceptance criteria:** Seluruh 14 checkbox SPEC-030 v0.5 ditandai terpenuhi; bukti dirangkum dalam 12 grup matriks coverage sebelumnya, test API/web/E2E, migration check, dan smoke PostgreSQL. Approval/re-publish dikecualikan sesuai keputusan klien dan menjadi scope SPEC-040.
- **Batasan/risiko:** B2 live tidak diuji; klien menerima mock untuk verifikasi kode. Migration downgrade sengaja tidak didukung demi mencegah kehilangan data; pemulihan memerlukan backup atau migrasi forward. SPEC-040 masih Blocked dan perlu menyelesaikan approval/re-publication. Tes API penuh belum dijalankan pada PostgreSQL.
- **Status:** SPEC-030 `Verified`; review independen dan validasi akhir selesai. Tidak ada commit atau staging.

### 2026-12-23 — Implementasi CLI seeder seeker/owner SPEC-030 v0.7

- **Perubahan:** Menambahkan CLI manual `python -m app.bootstrap_account --role seeker|owner --name ... --email ...` untuk membuat satu akun aktif per pemanggilan. Seeder mensyaratkan `KOSTARA_ENV=development`, menerima hanya database SQLite berbasis file atau PostgreSQL dengan host loopback, meminta password dan konfirmasi melalui prompt tersembunyi, menerapkan aturan email/password, dan menolak email duplikat. Admin tetap ditangani `bootstrap_admin`; tidak ada pemanggilan otomatis saat API startup.
- **Area/file:** `apps/api/app/bootstrap_account.py`, `apps/api/tests/test_bootstrap_account.py`.
- **Acceptance criterion terkait:** CLI mendukung role `seeker` dan `owner` saja; guard environment/database lokal; nama/email sebagai argumen; password dan konfirmasi tersembunyi; status akun `active`; duplikat ditolak; tidak ada auto-seed. Admin tetap di luar seeder baru.
- **Validasi:** `cd apps/api && uv run ruff check app tests migrations && uv run pytest -q` — Ruff lulus; 57 test lulus, 3 warning deprecation Alembic mengenai `path_separator`.
- **Review:** Tinjauan memeriksa guard environment/database, pemilihan role, prompt password, pembuatan akun, duplikat, error handling, dan test; tidak ditemukan blocker.
- **Batasan/risiko:** Validasi menggunakan test SQLite terisolasi dan tidak menghubungkan atau menulis ke PostgreSQL klien. Tiga warning Alembic tidak terkait dengan perubahan ini.
- **Status:** seluruh acceptance criteria SPEC-030 v0.8 memiliki bukti; review dan validasi selesai. SPEC-030 `Verified`.

### 2026-12-23 — Input fasilitas oleh pemilik (amendment v1.0)

- **Perubahan:** menambahkan migration `0006_facility_catalog`, endpoint `GET /owner/facilities`, field `facility_ids` pada create/update listing, dan syarat minimal satu fasilitas untuk submit review. Form pemilik menampilkan pilihan fasilitas.
- **Area/file:** `apps/api/app/{main.py,schemas.py}`, `apps/api/migrations/versions/0006_facility_catalog.py`, `apps/web/src/{App.tsx,Discovery.css}`, tes API, web, dan E2E.
- **Keputusan:** DEC-011. Tampilan mengikuti komponen filter fasilitas yang sudah ada; prinsip yang relevan dari tasteskill dan frontend-design dipakai (tepi sejajar, area sentuh 44px, respons hover). Gate tasteskill tidak dijalankan karena ditujukan untuk landing page.
- **Validasi:** `uv run ruff check .` — lulus; `uv run pytest -q` — 60 tes lulus, 3 warning deprecation Alembic; `npm test` — 22 tes lulus; `npm run build` — lulus; Playwright E2E — 4 tes lulus dengan Chromium lokal build 1228.
- **Batasan/risiko:** migration diuji pada SQLite, belum pada PostgreSQL lokal karena Docker tidak tersedia; CI menjalankannya pada PostgreSQL 17. Deploy membutuhkan image `api` dan `web` baru serta `alembic upgrade head`.
- **Status:** Implemented; menunggu review klien.

### 2026-12-23 — Penerimaan klien (v1.0)

- Klien menyatakan penyesuaian dan redesign sudah cukup dan meminta fitur berikutnya; amendment fasilitas ditandai `Verified` dengan bukti tes pada entri di atas.

### 2026-12-27 — Unggah foto di atas 1 MB diperbaiki

- **Laporan klien:** foto kos tidak bekerja di server.
- **Penyebab yang ditemukan:** nginx memakai batas bawaan 1 MB, sedangkan form dan API mengizinkan 10 MB. Di server klien, permintaan 1,1 MB ditolak `413` sebelum sampai ke API. Selain itu, `docker-compose.yml` tidak meneruskan variabel B2 ke API.
- **Perbaikan:** `client_max_body_size 11m` untuk `/api/` pada `apps/web/nginx.conf`; `docker-compose.yml` meneruskan kelima variabel `KOSTARA_B2_*`; README disesuaikan.
- **Validasi:** dengan nginx 1.24 lokal dan API tes, konfigurasi lama menolak 1,4 MB; konfigurasi baru menerima 1,4 dan 8,8 MB, dan foto 10,2 MB ditolak API dengan pesan yang benar. `docker compose config` meneruskan variabel B2.
- **Belum diuji:** penyimpanan B2 di server klien, karena membutuhkan akun pemilik dan akses ke pengaturan server.
