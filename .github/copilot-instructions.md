# Instruksi Implementasi Kostara

Instruksi ini berlaku untuk seluruh pekerjaan pada repository Kostara.

## Cara kerja bersama

- Perlakukan pengguna sebagai klien. Terima kebutuhan dalam bahasa sederhana; analyst/architect menerjemahkannya menjadi scope, dependensi, keputusan, spec, dan acceptance criteria sebelum coding.
- Jangan menganggap asumsi sebagai keputusan. Minta konfirmasi klien untuk perubahan perilaku produk, data sensitif, role/izin, kontrak API, atau scope.
- Jika pekerjaan didelegasikan ke developer, handoff harus menyertakan `SPEC-NNN`, versi spec, acceptance criteria, area yang boleh disentuh, validasi yang diminta, dan keputusan yang belum boleh diasumsikan.

## Aturan wajib sebelum implementasi

1. Identifikasi ID backlog dan `SPEC-NNN` pada [spec registry](../docs/specs/README.md).
2. Baca spec, status, dependensi, dan pertanyaan terbukanya. Jangan mulai implementasi pada spec `Proposed`, `Blocked`, atau `Deferred`.
3. Jika kebutuhan belum memiliki spec atau criteria belum dapat diuji, siapkan/perbarui spec dan minta persetujuan klien sebelum mengubah kode produk.
4. Jangan mengubah scope diam-diam. Jika temuan implementasi membutuhkan perubahan perilaku, data, API, akses, atau acceptance criteria, hentikan bagian yang terdampak, jelaskan opsi ke klien, perbarui riwayat spec setelah disetujui, lalu lanjutkan.
5. Untuk setiap spec, gunakan satu branch khusus dengan format `spec/SPEC-NNN-nama-singkat` (contoh: `spec/SPEC-010-public-discovery`). Jangan mengerjakan dua spec pada branch yang sama dan jangan commit implementasi spec baru langsung ke `main`.

## Selama dan setelah implementasi

- Gunakan ID spec yang sama pada handoff, task/commit/PR, dan log implementasi.
- Semua commit implementasi pada branch harus terkait dengan satu `SPEC-NNN`; gunakan ID itu pada pesan commit, misalnya `feat(SPEC-010): add public listing search`. PR diarahkan ke `main` dan hanya mencakup spec branch tersebut beserta perubahan spec/log yang diperlukan.
- Mulai branch dari `main` terbaru setelah dependency spec sebelumnya sudah merge. Jika ada dependency yang belum merge, tunggu atau diskusikan urutannya; jangan menyalin implementasi dependency ke branch spec lain.
- Branch SPEC-000 yang sudah terlanjur masuk ke commit bootstrap di `main` adalah pengecualian historis. Aturan satu branch per spec berlaku untuk semua spec berikutnya.
- Setelah setiap rangkaian perubahan yang bisa direview, append catatan pada `docs/implementation-logs/SPEC-NNN.md`: perubahan aktual, area/file, acceptance criteria terkait, keputusan, tes yang benar-benar dijalankan beserta hasil, tes yang dilewati/gagal, risiko, dan langkah berikutnya.
- Perbarui spec bila implementasi memperjelas atau mengubah aturan; sinkronkan `docs/05-data-model.md`, `docs/06-api-outline.md`, `docs/08-decisions-and-open-questions.md`, dan backlog jika terdampak.
- Jangan menyatakan tes lulus atau spec `Verified` tanpa bukti aktual dan review. Catat hal yang tidak diperiksa.
- Ikuti DoR/DoD di `docs/07-quality-and-testing.md`; jaga validasi, error handling, security, dan aksesibilitas.
- Jangan menaruh secret, token, data pribadi, atau dump produksi di dokumentasi/log.

## Status dan sumber kebenaran

- Roadmap delivery: `docs/10-implementation-roadmap.md`.
- Scope dan acceptance criteria: berkas spec pada `docs/specs/`.
- Hasil aktual dan bukti validasi: log ber-ID sama pada `docs/implementation-logs/`.
- Stack React + TypeScript + Vite, FastAPI, PostgreSQL, serta baseline Node 22 LTS + npm, Python 3.13 + uv, PostgreSQL 17 telah disetujui melalui DEC-003 dan SPEC-000 versi 1.0. Autentikasi ditetapkan DEC-004 dan object storage (Backblaze B2) DEC-005/006. Hosting produksi belum diputuskan.
