# SPEC-030 — Pengelolaan Listing Pemilik

**Status:** Blocked — model kamar, re-review, dan provider storage belum diputuskan
**Fase:** 4 — Pengelolaan listing pemilik
**Tanggal diperbarui:** 2026-12-10
**Sumber:** KOS-008–011, KOS-020 (sebagian), Data Model, API Outline

## Tujuan

Pemilik dapat mengelola informasi listing miliknya, mengunggah foto yang aman, dan menjaga informasi kamar/ketersediaan tetap konsisten.

## Aktor dan alur utama

Pemilik terautentikasi melihat listing sendiri, membuat draft, menyimpan perubahan, mengelola foto/kamar, melihat status, dan mengirim listing untuk moderasi. Kesalahan validasi menjaga input yang sudah dimasukkan.

## Scope

### Termasuk
- Dashboard pemilik; create/update/arsip sesuai kebijakan; validasi field wajib; foto; kamar dan ketersediaan; status listing; submit review; waktu update.
- Authorization server-side berdasarkan ownership dan pencatatan perubahan penting.

### Tidak termasuk
- Dashboard analitik bisnis, bulk import, billing, kontrak sewa, dan manajemen properti multi-cabang kompleks.

## Aturan dan data

- Hanya owner resource atau role admin yang diberi wewenang dapat memodifikasi listing/foto/kamar.
- Harga tidak negatif; jumlah kamar konsisten dan tidak negatif; aturan agregat vs kamar individual dipilih sebelum skema final.
- Upload membatasi ukuran, ekstensi, MIME, konten, dan jumlah; file tidak disimpan di web root atau filesystem ephemeral produksi.
- Perubahan listing approved mengikuti kebijakan re-review yang disepakati; jangan mempublikasikan perubahan sensitif sebelum aturan jelas.

## Kontrak API / integrasi

- Tautan ke endpoint `/owner/properties`, photos, rooms, dan `submit-review` pada API Outline.
- Storage memakai adapter/provider yang dipilih; jangan mengekspos credential storage ke browser.

## Acceptance criteria

- [ ] Dashboard hanya menampilkan listing milik akun aktif dan status/transisi terbaca.
- [ ] Create/update memvalidasi field wajib, menyimpan waktu perubahan, serta mempertahankan data pada error yang dapat diperbaiki.
- [ ] Akses resource milik owner lain ditolak pada semua endpoint terkait.
- [ ] Upload valid dapat ditampilkan; file di luar batas/jenis atau konten yang ditolak tidak disimpan sebagai aset publik.
- [ ] Ketersediaan tidak negatif atau melampaui jumlah total bila model agregat dipilih.
- [ ] Submit review mengubah status sesuai alur dan listing pending tidak masuk daftar publik.
- [ ] Audit event tersedia untuk perubahan sensitif sesuai kebijakan yang disepakati.

## Rencana validasi

- Unit/domain test validasi listing dan kamar; API integration test ownership dan transisi status.
- Upload tests untuk MIME/extension mismatch, ukuran batas, file invalid, dan storage failure.
- E2E create draft → edit → upload → submit review; test tidak kehilangan input pada error.

## Dependensi dan pertanyaan terbuka

- SPEC-000 dan SPEC-020.
- Keputusan satu listing per properti atau kamar, ketersediaan agregat vs individual, periode harga, field alamat, re-review, provider/batas storage.

## Risiko dan batasan

- Jangan menerima ekstensi saja sebagai validasi file; pertimbangkan malware scanning jika threat model/provider menuntutnya.
- Ketersediaan stale harus menunjukkan waktu pembaruan dan tidak menjanjikan reservasi.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft berdasarkan backlog, data model, dan API outline | Menunggu review |