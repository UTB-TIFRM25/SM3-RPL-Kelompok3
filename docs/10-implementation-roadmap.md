# Roadmap Implementasi Kostara

**Status:** aktif; fase 1–5 selesai; amendment fasilitas SPEC-030 menunggu review, lalu fase 6.
**Tanggal diperbarui:** 2026-12-23
**Acuan:** PRD, Product Backlog, Architecture Overview, Data Model, API Outline, dan Quality Plan.

## 1. Tujuan dan cara menggunakan dokumen

Roadmap ini mengurutkan pekerjaan dari keputusan produk sampai kesiapan pilot. Ini bukan janji tanggal rilis: sprint tetap berdurasi 1–2 minggu sesuai kapasitas tim dan setiap fase baru dimulai jika gate sebelumnya terpenuhi.

Setiap pekerjaan implementasi harus menunjuk satu `SPEC-NNN`. Acceptance criteria pada spec menjadi sumber scope dan bukti pengujian. Sebelum implementasi dimulai, spec diperbarui dan statusnya menjadi `Ready`; selama dan sesudah implementasi, log khusus spec mencatat perubahan kode, tes, keputusan, dan risiko. Prosedur lengkap serta tautan ke semua artefak ada di [spec registry](specs/README.md) dan [implementation log index](implementation-logs/README.md).

## 2. Peran dan alur keputusan

| Peran | Tanggung jawab |
|---|---|
| Klien / Product Owner | Menjelaskan tujuan dengan bahasa sendiri, memilih prioritas, menjawab keputusan produk, dan menerima hasil demo. |
| System analyst / solution architect | Mengurai kebutuhan menjadi alur, aturan, dependensi, batas scope, spesifikasi, keputusan arsitektur, dan kriteria penerimaan; menjaga tautan antar dokumen. |
| Developer | Mengimplementasikan spec yang berstatus `Ready`, mengusulkan perubahan teknis, dan menambahkan bukti kerja ke log spec. |
| QA / reviewer | Memeriksa acceptance criteria, risiko, tes, aksesibilitas, dan regresi; mencatat hasil sebelum spec dinyatakan terverifikasi. |

Perubahan yang mengubah perilaku produk, data yang disimpan, role/izin, kontrak API, atau scope perlu dibahas dengan klien sebelum spec dan backlog diperbarui. Keputusan teknis yang tidak mengubah tujuan produk dicatat di spec/log dan decision log bila berdampak lintas fitur.

## 3. Urutan delivery

Fase boleh dipecah menjadi sprint lebih kecil. Perkiraan sprint di bawah adalah urutan dan batas kapasitas kasar, bukan komitmen kalender.

| Fase | Tujuan | Scope / backlog | Hasil yang dapat didemokan | Gate sebelum lanjut |
|---|---|---|---|---|
| 0. Konfirmasi dan desain | Mengurangi keputusan yang bisa menyebabkan pengerjaan ulang. | DEC-002; keputusan harga/periode, bentuk listing-kamar, role, kanal kontak, autentikasi, storage, hosting, dan kesiapan stack. Siapkan SPEC-000 sampai SPEC-070. | Stack dan keputusan produk yang memengaruhi kontrak/data telah disetujui atau dicatat sebagai asumsi terbatas. | Klien menyetujui scope MVP; keputusan yang memblokir fitur aktif punya pemilik dan tenggat. |
| 1. Fondasi aplikasi | Menyiapkan proyek yang dapat dijalankan, diuji, dan dikembangkan konsisten. | SPEC-000; struktur React + TypeScript + Vite dan FastAPI modular monolith; PostgreSQL; konfigurasi lokal; migrasi awal; health endpoint; CI dasar. | Frontend dan API berjalan lokal, koneksi database teruji, CI menjalankan lint dan tes dasar. | Build bersih; migrasi berjalan dari database kosong; secret tidak disimpan di repository. |
| 2. Penemuan kos publik | Menyelesaikan manfaat inti bagi pencari tanpa mewajibkan login. | SPEC-010; KOS-004–007; seed data hanya untuk dev/test. | Pencari melihat listing approved, membuka detail, mencari, menggabungkan filter, mengurutkan, dan melihat empty/error state. | API tidak membocorkan listing non-publik; filter/pagination dan aksesibilitas dasar teruji. |
| 3. Akun dan akses | Menyediakan identitas serta batas akses untuk pemilik dan admin. | SPEC-020; KOS-001–003, KOS-019; autentikasi hanya setelah mekanisme session/cookie atau token diputuskan. | Registrasi/login/logout dan halaman terlindungi bekerja; role diperiksa server-side. | Tes negatif membuktikan pengguna anonim/role lain/owner lain ditolak tanpa membocorkan data. |
| 4. Pengelolaan listing pemilik | Memungkinkan pemilik memasukkan dan memperbarui data yang menjadi miliknya. | SPEC-030; KOS-008–011, KOS-020; object storage harus tersedia sebelum upload foto dipakai di lingkungan bersama. | Pemilik mengelola listing, foto, kamar, dan ketersediaan; status dan waktu pembaruan jelas. | Validasi upload, ownership, konsistensi jumlah kamar, dan transisi status teruji. |
| 5. Dashboard berdasarkan role | Memisahkan pekerjaan owner/admin dari discovery dan membuat alur approval owner dapat digunakan. | SPEC-040; KOS-001–003, KOS-008. | Owner aktif mengelola listing di `/owner`; admin menyetujui akun owner di `/admin`; seeker tetap pada discovery. | Role routing, API approval, route guards, dan alur pending/active owner diuji. |
| 6. Moderasi admin | Mengendalikan publikasi dan jejak keputusan. | SPEC-050; KOS-012–013, KOS-020. | Admin meninjau antrean listing, menyetujui/menolak/meminta revisi dengan alasan; hanya approved tampil publik. | Transisi status, audit trail, role admin, serta kasus perubahan listing approved diuji. |
| 7. Hardening dan pilot | Memastikan increment dapat diuji dengan stakeholder dan dipulihkan bila gagal. | SPEC-060; KOS-021–022, defect triage, smoke/security/performance/recovery test, UAT. | Staging berjalan dengan konfigurasi terpisah, panduan operasi dasar, bukti UAT, dan daftar known issues. | Checklist pilot pada quality plan disetujui; blocker/critical ditutup; backup restore dan rollback dibuktikan. |
| 8. Fitur lanjutan | Mengembangkan fitur di luar alur inti berdasarkan bukti kebutuhan. | SPEC-070; KOS-014–018: peta/jarak, kanal kontak atau chat, ulasan/rating. | Setiap fitur memiliki provider, aturan privasi, biaya, scope, dan hasil tes yang disepakati. | Tidak dimulai sebelum keputusan produk/provider dan risiko fiturnya disetujui. |

**Urutan penyesuaian:** jika keputusan autentikasi/storage belum siap, pekerjaan terkait ditahan; pekerjaan yang tidak bergantung padanya boleh maju. Peta, chat internal, ulasan, dan pembayaran bukan prasyarat pilot MVP.

### Kondisi per 2026-12-23

| Fase | Spec | Status |
|---|---|---|
| 1 | SPEC-000 | `Verified` |
| 2–3 | SPEC-010, SPEC-020 | `Implemented`: fungsi inti `Verified`; desain halaman awal dan form login menunggu review |
| 5 | SPEC-040 | `Implemented`: v1.2 `Verified`; amendment v1.3–v1.4 (desain dashboard admin dan pemilik) menunggu review |
| 4 | SPEC-030 | `Implemented`: v0.9 `Verified`; amendment v1.0 (fasilitas) menunggu review |
| 6 | SPEC-050 | Kebijakan diputuskan (DEC-012); menunggu amendment SPEC-030 merge |
| 7 | SPEC-060 | `Proposed` |
| 8 | SPEC-070 | `Deferred` |

**Celah yang masih terbuka:**

- **Penerbitan listing:** listing pemilik berhenti di `pending_review`; yang tampil publik hanya data contoh. Ditutup oleh SPEC-050.
- **Kontak pemilik:** pencari diminta mengonfirmasi ke pemilik tanpa ada kanal kontak. Usulan: pisahkan kontak eksternal sederhana dari SPEC-070 menjadi spec sendiri sebelum pilot; chat internal tetap ditunda.

Usulan kontak belum menjadi keputusan. Urutan yang disarankan: SPEC-030 v1.0 → SPEC-050 → kontak → SPEC-060.

## 4. Rencana sprint awal

Mapping ini memperluas baseline empat sprint di [Sprint Roadmap](03-sprint-roadmap.md); tim boleh mengubah pemisahan setelah estimasi dan refinement.

| Sprint kandidat | Sprint goal | Spec utama | Catatan dependensi |
|---|---|---|---|
| 1 | Kerangka proyek, pipeline tes, dan daftar/detail publik berjalan pada data dev. | SPEC-000, SPEC-010 | Selesaikan keputusan data listing yang diperlukan untuk kontrak read-only. |
| 2 | Pencari dapat menemukan listing melalui kata kunci, filter, pagination, dan detail. | SPEC-010 | UI publik tetap bisa dipakai tanpa login. |
| 3 | Pengguna dapat login dan pemilik mengelola draft listing. | SPEC-020, SPEC-030 | Auth dan ownership harus siap sebelum endpoint pemilik. |
| 4 | Owner mengelola listing di portal; admin menyetujui akun owner. | SPEC-030, SPEC-040 | SPEC-020 dan SPEC-030 harus siap; moderasi listing tetap menunggu SPEC-050. |
| 5 | Admin memoderasi listing dan status publik konsisten. | SPEC-050 | Checklist dan kebijakan moderasi disetujui sebelum implementasi. |
| 6 / buffer pilot | Increment lolos hardening, UAT, backup/restore, dan keputusan go/no-go. | SPEC-060 | Fitur P1 tidak mengambil kapasitas perbaikan blocker/critical. |

Durasi, kapasitas, story point, dan komitmen sprint ditetapkan tim saat Sprint Planning; tabel ini bukan estimasi person-day.

## 5. Aturan perubahan scope

1. Klien menyampaikan perubahan atau kebutuhan baru dengan bahasa sederhana.
2. Analyst mengidentifikasi spec, backlog item, data/API, role, dan fase yang terdampak; dampak dan opsi dijelaskan sebelum pekerjaan dimulai.
3. Klien menyetujui hasil yang diinginkan dan prioritas. Jika perilaku/acceptance criteria berubah, spec diperbarui dan perubahan dicatat di riwayat spec.
4. Developer mengerjakan hanya scope yang disetujui dan menambahkan satu entri log per rangkaian perubahan yang bermakna.
5. Reviewer memeriksa acceptance criteria dan bukti tes. Status menjadi `Verified` hanya setelah bukti memadai; jika belum, catat gap dan tindakan berikutnya.
6. Implementasi setiap `SPEC-NNN` berjalan pada branch tersendiri `spec/SPEC-NNN-nama-singkat`; satu branch/PR tidak mencampur beberapa spec. Branch dibuat dari `main` setelah dependency-nya merge, dan setiap commit mencantumkan ID spec.

Jangan menulis log seolah implementasi telah terjadi. Sebelum ada kode, catat status `Not started` dan keputusan/prasyarat yang masih terbuka saja.

## 6. Sumber kebenaran dan traceability

| Informasi | Sumber kebenaran |
|---|---|
| Tujuan dan kebutuhan produk | [PRD](01-product-requirements.md) |
| Prioritas dan acceptance criteria backlog | [Product Backlog](02-product-backlog.md) |
| Rencana delivery | Dokumen ini |
| Kebutuhan implementasi dan acceptance criteria per scope | Berkas `SPEC-NNN` pada [spec registry](specs/README.md) |
| Kontrak API dan model data | [API Outline](06-api-outline.md) dan [Data Model](05-data-model.md), diselaraskan saat spec berubah |
| Hasil kerja, tes, keputusan implementasi, dan risiko | Berkas dengan ID yang sama pada [implementation logs](implementation-logs/README.md) |
| Kriteria tes, DoR, dan DoD | [Quality Plan](07-quality-and-testing.md) |
| Keputusan lintas proyek dan pertanyaan terbuka | [Decision log](08-decisions-and-open-questions.md) |

Alur ID: `FR/KOS → SPEC-NNN → task/commit/PR → test evidence → implementation log`. Jika implementasi mengungkap kebutuhan berbeda, hentikan perubahan scope, bahas, lalu perbarui spec sebelum melanjutkan.

Protokol branch dan commit per spec dirinci di [Spec Registry](specs/README.md). SPEC-000 yang sudah di-commit ke `main` adalah bootstrap historis; mulai spec berikutnya, implementasi dilakukan pada branch spec sendiri dan digabung melalui PR.

## 7. Kriteria MVP siap pilot

- Alur publik daftar → pencarian/filter → detail berfungsi untuk data approved.
- Pemilik dapat mengelola listing/kamar/foto sesuai aturan role yang disepakati.
- Admin dapat memoderasi dan sistem menyimpan audit trail.
- Kriteria [quality plan](07-quality-and-testing.md) serta checklist sebelum pilot terpenuhi.
- Semua spec MVP berstatus `Verified` atau memiliki pengecualian yang disetujui klien dan dicatat beserta risikonya.
- Setiap perubahan implementasi memiliki log spec dengan hasil tes aktual; dokumentasi API/data model sesuai implementasi.
- Known issues, asumsi data, batas sistem, dan keputusan go/no-go disampaikan saat UAT.
