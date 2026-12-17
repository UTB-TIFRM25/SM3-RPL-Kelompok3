# Implementation Log — SPEC-010

**Spec:** [Penemuan Kos Publik](../specs/SPEC-010-public-discovery.md)
**Status:** In progress
**Implementer:** belum ditetapkan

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