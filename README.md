# Dokumentasi Pengembangan — Kostara

Dokumentasi awal untuk pengembangan **Aplikasi Kostara** menggunakan pendekatan Scrum. Dokumen ini menjadi acuan bersama Product Owner, Scrum Master, developer, QA, UI/UX, dan stakeholder.

## Tujuan produk

Mempertemukan pencari kos dan pemilik kos melalui informasi kos yang lengkap dan terkini, pencarian yang mudah, serta sarana pengelolaan data kos dan kamar.

## Paket dokumen

| Dokumen                                                                 | Kegunaan                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [01-product-requirements.md](docs/01-product-requirements.md)                         | PRD: tujuan, pengguna, ruang lingkup, kebutuhan, dan metrik keberhasilan |
| [02-product-backlog.md](docs/02-product-backlog.md)                                   | Product Backlog terurut dengan user story dan acceptance criteria        |
| [03-sprint-roadmap.md](docs/03-sprint-roadmap.md)                                     | Rencana awal empat sprint dan aktivitas Scrum                            |
| [04-architecture-overview.md](docs/04-architecture-overview.md)                       | Gambaran arsitektur awal dan pertimbangan teknis                         |
| [05-data-model.md](docs/05-data-model.md)                                             | Entitas data dan relasi awal                                             |
| [06-api-outline.md](docs/06-api-outline.md)                                           | Kontrak API awal untuk diskusi tim                                       |
| [07-quality-and-testing.md](docs/07-quality-and-testing.md)                           | Quality plan, strategi pengujian, dan Definition of Done                 |
| [08-decisions-and-open-questions.md](docs/08-decisions-and-open-questions.md)         | Asumsi, keputusan yang perlu disepakati, risiko, dan pertanyaan terbuka  |
| [09-uml-diagrams.md](docs/09-uml-diagrams.md)                                         | Use case, class, sequence, dan activity diagram untuk alur MVP           |
| [10-interface-mockup.md](docs/10-interface-mockup.md)                                 | Wireframe teks, navigasi, dan komponen interface untuk alur MVP          |
| [11-implementation-roadmap.md](docs/11-implementation-roadmap.md)                     | Fase implementasi, dependency, gate, dan traceability spec sampai pilot  |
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

- Status: **Draft awal — perlu validasi stakeholder**
- Versi: 0.1
- Tanggal: 2026-10-21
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

### Backend API

```bash
cd apps/api
uv sync --locked --python 3.13
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Readiness API: `http://127.0.0.1:8000/health`. Endpoint melaporkan `503` bila PostgreSQL belum tersedia.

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

Migration check memakai database lokal yang sudah dinyalakan:

```bash
cd apps/api
uv run alembic upgrade head
uv run alembic current
```
