# Implementation Log — SPEC-000

**Spec:** [Fondasi Aplikasi](../specs/SPEC-000-foundation.md)
**Status:** In progress
**Implementer:** GitHub Copilot (implementasi bersama klien)

## Riwayat

### 2026-12-10 — Scaffold fondasi dimulai

- **Task / commit / PR:** Fase 1, SPEC-000; belum ada commit/PR.
- **Implementer / reviewer:** GitHub Copilot / menunggu review klien.
- **Spec version dan acceptance criteria:** SPEC-000 versi 1.0; runtime dan package manager dikunci sesuai DEC-003.
- **Perubahan aktual dan area/file terdampak:** scaffold React + TypeScript + Vite di `apps/web`; FastAPI, SQLAlchemy, Alembic, dan pytest di `apps/api`; PostgreSQL 17 lokal di `docker-compose.yml`; CI di `.github/workflows/ci.yml`; instruksi setup di README.
- **Keputusan atau perubahan scope:** stack disetujui; Node 22 LTS + npm, Python 3.13 + uv, PostgreSQL 17. Hosting produksi, auth, dan object storage tetap di luar scope.
- **Validasi:** frontend `npm run lint`, `npm test` (2 lulus), `npm run build`, `npm audit` (0 vulnerability); backend `uv sync --locked --python 3.13`, `uv run ruff check .`, `uv run pytest` (2 lulus tanpa warning), `uv lock --check`; `alembic upgrade head` dan `alembic current` pada PostgreSQL lokal (revision `0001_initial`); browser fetch `/api/health` melalui Vite proxy menghasilkan HTTP 200 dan database `ok`; viewport 320px tidak overflow; `.venv`, `node_modules`, dan `dist` terkonfirmasi di-ignore Git.
- **Risiko, gap, atau known issue:** frontend memakai Node 26 lokal sementara CI/runtime baseline Node 22 LTS; versi resmi Node 22 belum diuji lokal. CI belum dijalankan pada GitHub; clean-checkout setup belum diuji.
- **Langkah berikutnya:** review cara setup dari README dan jalankan CI pada GitHub/checkout bersih; lengkapi gap sebelum menandai `Verified`.