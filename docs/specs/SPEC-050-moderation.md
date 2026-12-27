# SPEC-050 — Moderasi dan Audit

**Status:** Verified
**Fase:** 6 — Moderasi admin
**Tanggal diperbarui:** 2026-12-27
**Sumber:** KOS-012–013, KOS-020, FR-08/12, Data Model, API Outline

## Tujuan

Admin dapat memeriksa listing dan mengambil keputusan yang terlacak; publik hanya menerima listing yang memenuhi kebijakan publikasi.

## Aktor dan alur utama

Admin membuka antrean, memeriksa detail/foto, lalu menyetujui, menolak, atau meminta revisi. Penolakan/revisi menjelaskan tindakan yang perlu dilakukan pemilik. Pemilik melihat status dan alasan untuk listing miliknya.

## Scope

### Termasuk
- Antrean dan filter status; detail moderasi; aksi approve/reject/request revision; alasan keputusan; riwayat aktor/waktu/status lama/baru.
- Menjaga kebijakan visibilitas publik saat status/transisi berubah.

### Tidak termasuk
- Moderasi otomatis AI, eskalasi multi-level, SLA operasional, dan appeal workflow sampai disepakati.

## Aturan dan data

- Endpoint admin memerlukan role admin yang diperiksa server-side.
- Alasan wajib untuk reject/request revision; panjang, sanitasi, dan visibilitas alasan mengikuti kebijakan.
- Perubahan status atomik dan divalidasi agar aksi stale/duplikat tidak menimpa keputusan terbaru.
- Audit trail bersifat append-only pada level aplikasi; akses dan retensinya dibatasi.

## Kontrak API / integrasi

- `GET /admin/properties` (filter status dan pagination), `GET /admin/properties/{id}`, serta `POST .../approve`, `.../reject`, dan `.../request-revision`. Rinciannya di [API Outline](../06-api-outline.md) bagian 5.
- Keputusan menyertakan `version` dari detail yang dibuka admin. Bila isi atau status sudah berubah, server menjawab `409` dan tidak menyimpan apa pun.

## Acceptance criteria

- [x] Hanya admin dapat membaca antrean dan mengirim keputusan moderasi.
- [x] Admin dapat melihat data yang diperlukan untuk checklist keputusan.
- [x] Approve membuat listing eligible untuk tampil publik; pending/rejected/revision/archived tidak terlihat publik.
- [x] Reject/revision tanpa alasan ditolak; alasan tampil hanya pada pihak yang berwenang.
- [x] Setiap keputusan menyimpan aktor, waktu, aksi, status lama/baru, dan alasan relevan.
- [x] Keputusan pada status yang sudah berubah ditolak/ditangani sebagai conflict, bukan menimpa tanpa jejak.
- [x] Pemilik dapat membaca keputusan untuk listing sendiri tetapi tidak dapat mengubah audit event.

## Rencana validasi

- Domain test transisi status; API tests untuk role, alasan wajib, conflict, dan filter antrean.
- E2E admin approve/reject/revision lalu verifikasi visibilitas publik dan status owner.
- Review audit log untuk data berlebihan, manipulasi, dan kebocoran lintas role.

## Dependensi dan pertanyaan terbuka

- SPEC-020, SPEC-030, dan SPEC-040 sudah tersedia.
- Kebijakan moderasi disetujui klien melalui DEC-012; data wajib mengikuti DEC-011.

### Keputusan yang diterapkan

- **Checklist:** nama, deskripsi, area, tipe kamar dengan harga, minimal satu kamar, minimal satu fasilitas, dan nomor WhatsApp (SPEC-080) diperiksa lagi oleh server saat menyetujui; foto disarankan.
- **Alasan:** wajib untuk penolakan dan permintaan revisi, maksimal 500 karakter, terlihat oleh pemilik listing. Nama admin tidak dikirim ke pemilik.
- **Tolak dan revisi:** keduanya dapat diperbaiki lalu diajukan ulang.
- **Pembatalan:** semua admin dapat menurunkan listing approved menjadi `needs_revision` dengan alasan.
- **Akun dihapus:** listing diarsipkan dan riwayat moderasinya tetap ada (SPEC-110).
- **Riwayat:** disimpan di tabel `moderation_events` tanpa endpoint ubah/hapus. Masa retensi belum ditetapkan; data tidak dihapus otomatis.
- **Perubahan kamar:** mengubah status kamar tidak membatalkan peninjauan yang sedang berjalan.

## Risiko dan batasan

- Bug publikasi dapat menampilkan listing belum layak; query publik harus selalu memakai kebijakan status server.
- Jangan gunakan log observability umum sebagai pengganti audit domain.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft berdasarkan backlog dan kontrak awal | Menunggu review |
| 0.2 | 2026-12-23 | Mencatat kondisi dependensi dan kode saat ini serta usulan keputusan moderasi; status tetap Blocked. | Menunggu persetujuan klien |
| 1.0 | 2026-12-23 | Kebijakan DEC-012 dimasukkan, kontrak API dan conflict ditetapkan, lalu diimplementasikan. | Klien (DEC-012; hasil diterima 2026-12-27) |
| 1.1 | 2026-12-27 | Checklist dan dampak penghapusan akun disesuaikan dengan aplikasi; tanpa perubahan perilaku. | Penyelarasan dokumen |
