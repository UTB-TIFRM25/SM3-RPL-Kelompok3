# Implementation Log — SPEC-000

**Spec:** [Fondasi Aplikasi](../specs/SPEC-000-foundation.md)
**Status:** Verified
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

### 2026-12-10 — Verifikasi checkout bersih

- **Task / commit / PR:** Verifikasi commit `4894667` melalui clone sementara `/tmp/kostara-clean-y6xoiL/repo`; clone clean dan tidak mengubah working tree pengguna.
- **Implementer / reviewer:** GitHub Copilot / system analyst.
- **Spec version dan acceptance criteria:** SPEC-000 versi 1.1; seluruh acceptance criteria telah diverifikasi.
- **Perubahan aktual dan area/file terdampak:** Tidak ada perubahan kode aplikasi pada clone verifikasi. Tautan README, sprint roadmap, dan instruksi Copilot di working tree diselaraskan ke `docs/10-implementation-roadmap.md`; dokumentasi mockup yang dihapus tidak dipulihkan.
- **Keputusan atau perubahan scope:** Klien mengonfirmasi GitHub Actions sukses; baseline Node 22 dianggap terverifikasi melalui workflow CI. Hosting/auth/storage tetap di luar SPEC-000.
- **Validasi:** Dari clone bersih: `npm ci`; `npm run lint`; `npm test` (2 lulus); `npm run build`; `npm audit` (0 vulnerability); `uv sync --locked --python 3.13`; `uv run ruff check .`; `uv run pytest` (2 lulus); `uv lock --check`; migration Alembic pada database PostgreSQL baru `kostara_clean_checkout` mencapai `0001_initial (head)` lalu database tes dihapus; API clean-clone `/health` memberi HTTP 200; Vite dev server clean-clone berhasil dirender di browser dan proxy `/api/health` memberi HTTP 200 dengan database `ok`; viewport 320px tidak overflow. Klien mengonfirmasi GitHub Actions sukses pada baseline Node 22.
- **Risiko, gap, atau known issue:** npm memberi warning bahwa install script esbuild diblokir oleh kebijakan lokal, tetapi tes dan build berhasil; uv memberi warning hardlink lalu fallback copy, tanpa dampak fungsional. Working tree aktif memiliki perubahan dokumentasi roadmap yang tidak termasuk clone commit dan tidak diubah oleh verifikasi.
- **Langkah berikutnya:** SPEC-000 selesai; lanjut ke SPEC-010 setelah scope/acceptance criteria penemuan kos publik disetujui.