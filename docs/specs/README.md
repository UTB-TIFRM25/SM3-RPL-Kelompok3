# Spec Registry — Kostara

Spec adalah kontrak kerja untuk satu scope implementasi. Spec menjabarkan kebutuhan produk menjadi perilaku, aturan, acceptance criteria, dampak data/API, tes, dependensi, dan pertanyaan terbuka. Jangan mulai coding jika acceptance criteria belum dapat diverifikasi.

## Registry

| ID | Nama | Fase | Backlog | Status | Spec | Log |
|---|---|---:|---|---|---|---|
| SPEC-000 | Fondasi aplikasi | 1 | KOS-019 (sebagian) | Verified | [Spec](SPEC-000-foundation.md) | [Log](../implementation-logs/SPEC-000.md) |
| SPEC-010 | Penemuan kos publik | 2 | KOS-004–007, KOS-022 (sebagian) | Implemented: v1.3 menunggu review (v1.2 Verified) | [Spec](SPEC-010-public-discovery.md) | [Log](../implementation-logs/SPEC-010.md) |
| SPEC-020 | Akun dan kontrol akses | 3 | KOS-001–003, KOS-019 | Implemented: v1.5 menunggu review (v1.4 Verified) | [Spec](SPEC-020-identity-access.md) | [Log](../implementation-logs/SPEC-020.md) |
| SPEC-030 | Pengelolaan listing pemilik | 4 | KOS-008–011, KOS-020 (sebagian) | Implemented: v1.0 menunggu review (v0.9 Verified) | [Spec](SPEC-030-owner-listings.md) | [Log](../implementation-logs/SPEC-030.md) |
| SPEC-040 | Dashboard berdasarkan role | 5 | KOS-001–003, KOS-008 | Implemented: v1.4 menunggu review (v1.2 Verified) | [Spec](SPEC-040-role-dashboards.md) | [Log](../implementation-logs/SPEC-040.md) |
| SPEC-050 | Moderasi dan audit | 6 | KOS-012–013, KOS-020 | Blocked: kebijakan moderasi | [Spec](SPEC-050-moderation.md) | [Log](../implementation-logs/SPEC-050.md) |
| SPEC-060 | Hardening dan pilot | 7 | KOS-021–022, KOS-019 | Proposed | [Spec](SPEC-060-pilot-readiness.md) | [Log](../implementation-logs/SPEC-060.md) |
| SPEC-070 | Fitur lanjutan | 8 | KOS-014–018 | Deferred | [Spec](SPEC-070-later-features.md) | [Log](../implementation-logs/SPEC-070.md) |

Status: `Proposed` = perlu refinement; `Blocked` = menunggu keputusan/dependensi; `Ready` = klien menyetujui scope dan criteria teruji; `In progress` = implementasi berjalan; `Implemented` = kode selesai namun belum diverifikasi; `Verified` = criteria dan bukti validasi lulus; `Deferred` = sengaja tidak masuk MVP.

## Aturan perubahan

1. Analyst membuat atau memperbarui spec dari PRD/backlog, menyebut requirement dan ID backlog sumbernya.
2. Setiap perubahan pada perilaku, data, API, role, atau acceptance criteria dicatat di riwayat spec sebelum developer melanjutkan implementasi.
3. Klien menyetujui scope dan acceptance criteria; status spec menjadi `Ready`. Asumsi yang belum diputuskan ditulis sebagai pertanyaan, bukan diperlakukan sebagai fakta.
4. Developer merujuk `SPEC-NNN` pada branch/PR/commit dan menambahkan hasil ke [log per spec](../implementation-logs/README.md).
5. Reviewer/QA mencatat perintah tes dan hasil aktual. Status `Verified` hanya untuk criteria yang memiliki bukti; tes yang tidak dijalankan wajib dicatat.
6. Jika implementasi mengubah API atau data, spec, [API Outline](../06-api-outline.md), [Data Model](../05-data-model.md), dan decision log diperbarui sesuai dampak.

## Branch dan commit per spec

- Setiap spec implementasi memiliki branch tersendiri dengan format `spec/SPEC-NNN-nama-singkat`, misalnya `spec/SPEC-010-public-discovery`.
- Satu branch hanya mengerjakan satu `SPEC-NNN`. Jangan menggabungkan pekerjaan dua spec ke satu branch atau satu PR.
- Buat branch dari `main` terbaru setelah semua dependency spec yang dibutuhkan sudah merge. PR ditujukan ke `main` dan memuat hanya perubahan spec tersebut, tesnya, dan dokumentasi/log yang terdampak.
- Setiap commit pada branch mencantumkan ID spec, misalnya `feat(SPEC-010): add public listing search`.
- Setelah PR merge, update status spec dan registry. Branch dapat dihapus setelah merge sesuai kebijakan repository.
- SPEC-000 merupakan pengecualian historis karena scaffold bootstrap sudah di-commit ke `main` sebelum aturan ini ditetapkan; aturan ini berlaku mulai spec berikutnya.

## Template

Gunakan [template spec](templates/spec-template.md) untuk spec baru. ID baru ditambahkan ke tabel registry dan implementation-log index sebelum coding dimulai.
