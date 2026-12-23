# SPEC-050 — Moderasi dan Audit

**Status:** Blocked — checklist dan transisi keputusan perlu persetujuan produk
**Fase:** 6 — Moderasi admin
**Tanggal diperbarui:** 2026-12-23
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

- Tautan ke `/admin/properties?status=pending_review` serta approve/reject/request-revision di API Outline.
- Tetapkan respons untuk status conflict dan bentuk payload keputusan.

## Acceptance criteria

- [ ] Hanya admin dapat membaca antrean dan mengirim keputusan moderasi.
- [ ] Admin dapat melihat data yang diperlukan untuk checklist keputusan.
- [ ] Approve membuat listing eligible untuk tampil publik; pending/rejected/revision/archived tidak terlihat publik.
- [ ] Reject/revision tanpa alasan ditolak; alasan tampil hanya pada pihak yang berwenang.
- [ ] Setiap keputusan menyimpan aktor, waktu, aksi, status lama/baru, dan alasan relevan.
- [ ] Keputusan pada status yang sudah berubah ditolak/ditangani sebagai conflict, bukan menimpa tanpa jejak.
- [ ] Pemilik dapat membaca keputusan untuk listing sendiri tetapi tidak dapat mengubah audit event.

## Rencana validasi

- Domain test transisi status; API tests untuk role, alasan wajib, conflict, dan filter antrean.
- E2E admin approve/reject/revision lalu verifikasi visibilitas publik dan status owner.
- Review audit log untuk data berlebihan, manipulasi, dan kebocoran lintas role.

## Dependensi dan pertanyaan terbuka

- SPEC-020, SPEC-030, dan SPEC-040 sudah tersedia; dashboard admin memiliki sidebar tempat menu moderasi dapat ditambahkan.
- Kondisi kode saat ini: belum ada endpoint moderasi, dan `audit_events` belum menyimpan status lama/baru maupun alasan sehingga diperlukan migration.
- Klien menetapkan checklist admin, alasan yang tampil ke pemilik, re-review setelah edit, status final, dan siapa yang dapat membatalkan keputusan.

### Usulan keputusan — belum disetujui klien

- **Checklist:** nama, deskripsi, area, harga, fasilitas, dan minimal satu kamar wajib ada; foto disarankan. Syarat fasilitas bergantung pada tersedianya input fasilitas untuk pemilik.
- **Alasan:** wajib untuk penolakan dan permintaan revisi, maksimal 500 karakter, terlihat oleh pemilik listing.
- **Tolak dan revisi:** keduanya dapat diperbaiki lalu diajukan ulang, sesuai perilaku `submit-review` saat ini.
- **Pembatalan:** semua admin dapat mengubah listing approved menjadi `needs_revision` dengan alasan.
- **Riwayat:** setiap keputusan disimpan permanen dengan admin, waktu, status lama/baru, dan alasan.

## Risiko dan batasan

- Bug publikasi dapat menampilkan listing belum layak; query publik harus selalu memakai kebijakan status server.
- Jangan gunakan log observability umum sebagai pengganti audit domain.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft berdasarkan backlog dan kontrak awal | Menunggu review |
| 0.2 | 2026-12-23 | Mencatat kondisi dependensi dan kode saat ini serta usulan keputusan moderasi; status tetap Blocked. | Menunggu persetujuan klien |
