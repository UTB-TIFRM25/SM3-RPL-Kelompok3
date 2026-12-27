# SPEC-060 — Hardening dan Kesiapan Pilot

**Status:** Deferred — dibuka kembali bila aplikasi akan dipublikasikan (DEC-014)
**Fase:** 7 — Hardening dan pilot
**Tanggal diperbarui:** 2026-12-27
**Sumber:** KOS-019, KOS-021–022, Quality Plan, Architecture Overview

## Tujuan

Membuktikan MVP cukup aman, dapat diuji, dipantau, dan dipulihkan untuk pilot terbatas.

## Scope

### Termasuk
- Smoke/regression dan security checks; layout responsif dan aksesibilitas dasar; logging/health/monitoring; backup/restore; konfigurasi staging; panduan deploy/rollback; UAT dan known issues.

### Tidak termasuk
- SLA produksi penuh, autoscaling tingkat enterprise, disaster recovery multi-region, dan compliance certification tanpa kebutuhan yang disetujui.

## Aturan dan data

- Staging/prod memakai secret dan data terpisah; data nyata hanya digunakan dengan persetujuan dan perlindungan sesuai kebijakan.
- Log tidak memuat password, token, session ID, atau payload pribadi yang tidak diperlukan.
- Backup dianggap valid hanya setelah restore ke environment uji dibuktikan.

## Acceptance criteria

- [ ] Smoke test alur pencari, pemilik, dan admin lulus pada staging.
- [ ] Tes akses role/ownership, validasi input/upload, dan publikasi status lulus.
- [ ] Tidak ada blocker/critical terbuka; major yang diterima memiliki workaround, owner, dan persetujuan klien.
- [ ] Health, error logging, dan alert minimum bekerja tanpa mengekspos rahasia.
- [ ] Backup dapat dipulihkan; langkah, waktu, dan hasil restore dicatat.
- [ ] Rollback/deploy runbook dicoba oleh anggota tim selain penulis bila memungkinkan.
- [ ] UAT, persetujuan go/no-go, batasan data contoh, dan known issues tercatat.
- [ ] Halaman utama/form diuji dengan keyboard dan viewport yang disepakati; reduced-motion dan alt/label dasar diperiksa.

## Rencana validasi

- Jalankan quality checklist dan seluruh smoke tests; security regression; browser checks; restore drill; UAT dengan role yang mewakili pengguna.
- Catat versi/build, environment, perintah, hasil, tanggal, dan penanggung jawab di log SPEC-060.

## Dependensi dan pertanyaan terbuka

- SPEC-000, SPEC-010, SPEC-020, SPEC-030, SPEC-040, SPEC-050.
- Hosting, target performa, RPO/RTO, contact operator, kebijakan retensi, dan kriteria pilot disetujui sebelum go/no-go.

## Temuan deployment uji 2026-12-23

- Deployment masih memakai HTTP dan cookie sesi tanpa `Secure`; perlu HTTPS dan `KOSTARA_ENV=production` sebelum dibuka ke publik.
- `/api/docs` dan `/api/openapi.json` dapat diakses tanpa login.
- Sebagian pesan API dan label status masih berbahasa Inggris.
- axe melaporkan kontras kurang pada label langkah pencarian dan nama aksesibel yang tidak cocok dengan teks, antara lain pada logo.

## Risiko dan batasan

- Lulus checklist tidak berarti aplikasi bebas risiko; residual risk dan known issues harus disampaikan kepada klien.
- Jangan memakai data personal nyata untuk demo bila data sintetis mencukupi.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft kriteria pilot awal | Menunggu review |
| 0.2 | 2026-12-23 | Mencatat temuan deployment uji sebagai masukan; acceptance criteria tidak berubah. | Menunggu review |
| 0.3 | 2026-12-27 | Ditunda karena aplikasi belum direncanakan untuk dipublikasikan; isi spec tidak berubah. | Klien (DEC-014) |
