# Dokumentasi Pengembangan — Kostara

Dokumentasi untuk pengembangan **Aplikasi Kostara** menggunakan pendekatan Scrum. Dokumen ini menjadi acuan bersama Product Owner, Scrum Master, developer, QA, UI/UX, dan stakeholder.

## Tujuan produk

Mempertemukan pencari kos dan pemilik kos melalui informasi kos yang lengkap dan terkini, pencarian yang mudah, serta sarana pengelolaan data kos dan kamar.

## Paket dokumen

| Dokumen                                                                 | Kegunaan                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [01-product-requirements.md](docs/01-product-requirements.md)                         | PRD: tujuan, pengguna, ruang lingkup, kebutuhan, dan metrik keberhasilan |
| [02-product-backlog.md](docs/02-product-backlog.md)                                   | Product Backlog terurut dengan user story dan acceptance criteria        |
| [03-sprint-roadmap.md](docs/03-sprint-roadmap.md)                                     | Rencana awal empat sprint dan aktivitas Scrum                            |
| [04-architecture-overview.md](docs/04-architecture-overview.md)                       | Arsitektur, stack, keamanan, dan operasional                             |
| [05-data-model.md](docs/05-data-model.md)                                             | Entitas data dan relasi                                                  |
| [06-api-outline.md](docs/06-api-outline.md)                                           | Daftar endpoint, akses, dan aturan API                                   |
| [07-quality-and-testing.md](docs/07-quality-and-testing.md)                           | Quality plan, strategi pengujian, dan Definition of Done                 |
| [08-decisions-and-open-questions.md](docs/08-decisions-and-open-questions.md)         | Asumsi, keputusan yang perlu disepakati, risiko, dan pertanyaan terbuka  |
| [09-uml-diagrams.md](docs/09-uml-diagrams.md)                                         | Use case, class, sequence, activity, dan state diagram                   |
| [10-implementation-roadmap.md](docs/10-implementation-roadmap.md)                     | Fase implementasi, dependency, gate, dan traceability spec sampai pilot  |
| [specs/README.md](docs/specs/README.md)                                               | Registry spec, status, acceptance criteria, dan aturan persetujuan       |
| [implementation-logs/README.md](docs/implementation-logs/README.md)                   | Log implementasi append-only per spec dan template pencatatan            |

Instruksi kerja Copilot untuk workflow spec-first dan log wajib: [.github/copilot-instructions.md](.github/copilot-instructions.md).

## Cara menggunakan

1. Product Owner dan stakeholder meninjau PRD serta pertanyaan terbuka.
2. Tim memperkirakan dan memprioritaskan backlog saat refinement.
3. Pada Sprint Planning, pilih item yang memenuhi kriteria kesiapan dan sesuai kapasitas tim.
4. Sebelum coding, pastikan item memiliki `SPEC-NNN` berstatus `Ready` dan acceptance criteria yang disetujui.
5. Catat perubahan implementasi dan bukti validasi di log dengan ID spec yang sama; perbarui API/Data Model dan decision log bila terdampak.
6. Setelah Sprint Review, perbarui backlog, status spec, dan dokumentasi berdasarkan keputusan yang disepakati.

## Status dokumen

- Status: **fitur MVP selesai** — SPEC-000 sampai SPEC-050 dan SPEC-080 sampai SPEC-120 `Verified`; SPEC-060 (kesiapan publikasi) dan SPEC-070 (fitur lanjutan) ditunda. Status terkini ada di [spec registry](docs/specs/README.md).
- Diperbarui: 2026-12-27
- Dasar: materi presentasi “Aplikasi Kos-kosan Online — Metode Scrum”.
- Catatan: detail teknis, kebijakan bisnis, dan angka target yang tidak disebutkan dalam presentasi ditulis sebagai usulan/asumsi, bukan keputusan final.

## Prinsip pengelolaan dokumen

- Perubahan ruang lingkup harus tercermin pada PRD dan Product Backlog.
- Jangan menganggap estimasi sprint sebagai komitmen tanggal rilis sebelum kapasitas dan dependensi divalidasi.
- Keputusan penting dicatat di `08-decisions-and-open-questions.md`.

## Menjalankan fondasi aplikasi

### Prasyarat

- Node.js 22 LTS (minimal 22.12) dan npm.
- Python 3.13 dan [uv](https://docs.astral.sh/uv/).
- Docker Compose.

### Database lokal

Dari root repository:

```bash
docker compose up -d db
```

Kredensial pada Compose hanya untuk development lokal. Jangan gunakan di staging atau production.

### Jalankan seluruh aplikasi dengan Docker Compose

Dari root repository, bangun image dan jalankan migration secara eksplisit sebelum service aplikasi:

```bash
docker compose build api web
docker compose --profile tools run --rm migrate
docker compose up -d db api web
```

Buka `http://127.0.0.1:8080`. Web container meneruskan `/api/*` ke service API. Untuk menghentikan stack: `docker compose down`; volume database lokal tetap tersimpan. Tambahkan `-v` hanya bila memang ingin menghapus data lokal.

Port host dapat dioverride dengan `DB_HOST_PORT`, `API_HOST_PORT`, dan `WEB_HOST_PORT`. Port internal API dapat dioverride bersama-sama melalui `API_PORT`; target `API_UPSTREAM` pada web otomatis mengikuti nilai tersebut. `DATABASE_URL` juga dapat diberikan lewat environment, tetapi nilai production jangan disimpan di repository. Compose memakai `KOSTARA_ENV=development` untuk localhost; deployment production wajib menetapkan `KOSTARA_ENV=production` agar cookie sesi beratribut `Secure`.

Jika port default API sudah digunakan, jalankan Compose dengan port host alternatif:

```bash
API_HOST_PORT=18000 WEB_HOST_PORT=18080 docker compose up -d db api web
```

Dalam contoh ini aplikasi tersedia di `http://127.0.0.1:18080` dan API langsung di `http://127.0.0.1:18000`.

### Backend API

```bash
cd apps/api
uv sync --locked --python 3.13
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Readiness API: `http://127.0.0.1:8000/health`. Endpoint melaporkan `503` bila PostgreSQL belum tersedia.

Untuk mengisi listing demonstrasi secara eksplisit di database lokal setelah migration:

```bash
cd apps/api
KOSTARA_ENV=development uv run python -m app.seed_demo
```

Listing seed ditandai `Contoh data`; perintah menolak environment selain development dan host database non-lokal. Host service `db` di Docker Compose diizinkan saat `KOSTARA_ENV=development`; database remote lain tetap membutuhkan opt-in tambahan.

Untuk database development jarak jauh yang kosong, remote seed harus diaktifkan secara eksplisit. Jangan gunakan pada production. Masukkan password saat prompt `psql` atau melalui secret manager; jangan taruh password di `DATABASE_URL`, shell history, atau file repository.

```bash
cd apps/api
read -rsp "Password database: " PGPASSWORD; export PGPASSWORD; printf '\n'
export DATABASE_URL="postgresql+psycopg://kostara@<host>:<port>/<database>"
KOSTARA_ENV=development KOSTARA_ALLOW_REMOTE_DEMO_SEED=1 uv run alembic upgrade head
KOSTARA_ENV=development KOSTARA_ALLOW_REMOTE_DEMO_SEED=1 uv run python -m app.seed_demo
unset PGPASSWORD DATABASE_URL
```

Pastikan schema benar-benar kosong atau berada pada migration baseline yang diharapkan sebelum menjalankan perintah. Seed bersifat idempotent untuk listing demo Kostara.

### Frontend

Di terminal lain:

```bash
cd apps/web
npm ci
npm run dev
```

Buka URL yang ditampilkan Vite (default `http://127.0.0.1:5173`). Proxy development meneruskan `/api/*` ke backend lokal.

### Validasi

```bash
cd apps/web
npm run lint && npm test && npm run build

cd ../api
uv run ruff check . && uv run pytest
```

E2E Playwright menyalakan API dan web sendiri dengan database SQLite sementara:

```bash
cd apps/web
npx playwright install chromium   # sekali saja
npm run test:e2e
```

Migration check memakai database lokal yang sudah dinyalakan:

```bash
cd apps/api
uv run alembic upgrade head
uv run alembic current
```

### Build dan publish Docker images

Repository menghasilkan dua image: `<username>/kostara-api` dan `<username>/kostara-web`. Workflow `.github/workflows/docker-publish.yml` membangun keduanya pada pull request tanpa publish; setelah push ke `main` atau tag `v*`, image dipush dengan tag `latest` (main), tag rilis, dan commit SHA.

Sebelum merge/push yang akan menerbitkan image, atur di GitHub repository **Settings → Secrets and variables → Actions**:

- Variable `DOCKERHUB_USERNAME`: username akun DockerHub.
- Secret `DOCKERHUB_TOKEN`: DockerHub access token dengan izin write.

Jangan simpan PAT sebagai Actions variable atau di repository. Migration harus dijalankan secara terkontrol sebelum menerima traffic; container API tidak menjalankan migration otomatis. Container web melayani SPA dan meneruskan `/api/*` ke target `API_UPSTREAM` yang diberikan saat runtime.

### Konfigurasi container saat runtime

Konfigurasi container dibaca saat runtime; ubah nilainya saat `docker run` atau pada `environment:` di Compose, tanpa rebuild image:

- API:
  - `DATABASE_URL` (koneksi database) dan `PORT` (default `8000`).
  - `KOSTARA_ENV`: tanpa nilai ini API memakai mode production dan cookie sesi hanya dikirim lewat HTTPS, sehingga login lewat HTTP biasa gagal. Isi `development` hanya untuk pemakaian lokal.
  - `KOSTARA_TRUST_PROXY`: isi `true` hanya bila API berada di belakang proxy tepercaya, agar batas pendaftaran dihitung per alamat pengunjung.
  - `NOMINATIM_URL` (opsional): alamat layanan yang mengubah titik di peta menjadi nama area. Bila kosong, API memakai `https://nominatim.openstreetmap.org`, yang dibatasi 1 permintaan per detik ([aturan pakai](https://operations.osmfoundation.org/policies/nominatim/)). Server API perlu akses internet ke alamat ini; tanpa itu pemilik tidak dapat membuat listing atau memindahkan pin. Jalankan satu worker API, karena jeda permintaan dihitung per proses.
  - `PHOTON_URL` (opsional): layanan saran area saat pencari mengetik. Bila kosong, API memakai `https://photon.komoot.io`, layanan gratis untuk pemakaian wajar tanpa jaminan ketersediaan. Tanpa layanan ini saran tidak muncul, tetapi pencarian tetap berjalan.
  - `NOMINATIM_USER_AGENT` (opsional): identitas aplikasi pada kedua layanan tersebut; bawaan `Kostara/1.0`.
- Web: `API_UPSTREAM` (host dan port API, tanpa skema; default `api:8000`). Bila HTTPS berakhir di proxy atau tunnel di depan web (misalnya Cloudflare Tunnel), proxy itu harus mengirim `X-Forwarded-Proto: https` dan `Host` yang dibuka pengunjung; tanpa keduanya login ditolak `403`.

Contoh Compose untuk deployment:

```yaml
services:
  api:
    image: <username>/kostara-api:latest
    environment:
      DATABASE_URL: ${DATABASE_URL:?set DATABASE_URL}
      KOSTARA_ENV: production
      KOSTARA_TRUST_PROXY: "true"
      PORT: "8000"
  web:
    image: <username>/kostara-web:latest
    environment:
      API_UPSTREAM: api:8000
    ports:
      - "80:80"
    depends_on:
      - api
```

Simpan `DATABASE_URL` deployment di secret manager atau environment host; jangan commit nilai produksi ke file Compose.

Upload foto membutuhkan kelima variabel berikut pada service API; tanpa variabel tersebut upload dijawab `503`, dan bila hanya sebagian yang diisi API gagal start:

- `KOSTARA_B2_ENDPOINT_URL` (wajib HTTPS), `KOSTARA_B2_BUCKET`, `KOSTARA_B2_REGION`
- `KOSTARA_B2_ACCESS_KEY_ID`, `KOSTARA_B2_SECRET_ACCESS_KEY`

`docker-compose.yml` di repository meneruskan kelima variabel itu dari environment host atau file `.env` di sebelahnya (jangan di-commit). Bila ada proxy lain di depan web, izinkan isi permintaan minimal 11 MB; batas bawaan nginx hanya 1 MB.

### Bootstrap admin pertama

Setelah migration selesai, buat admin pertama sekali saja dari `apps/api`. Masukkan password saat prompt; jangan menaruh password pada command line atau file environment:

```bash
cd apps/api
uv run python -m app.bootstrap_admin --name "Nama Admin" --email admin@example.com
```

Akun berikutnya, termasuk admin lain, dibuat dari menu **Kelola user** di dashboard admin.

### Membuat akun development

Untuk membuat akun `seeker` atau `owner` yang langsung aktif di database lokal (ditolak di luar `KOSTARA_ENV=development` atau pada database non-lokal), dengan `DATABASE_URL` yang sudah diatur:

```bash
cd apps/api
KOSTARA_ENV=development uv run python -m app.bootstrap_account --role owner --name "Nama Pemilik" --email owner@example.com
```
