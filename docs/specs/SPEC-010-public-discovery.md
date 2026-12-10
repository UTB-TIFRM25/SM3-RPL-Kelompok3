# SPEC-010 — Penemuan Kos Publik

**Status:** Proposed; perlu konfirmasi aturan data listing
**Fase:** 2 — Penemuan kos publik
**Tanggal diperbarui:** 2026-12-10
**Sumber:** KOS-004–007, FR-02–04, API Outline, Data Model, mockup pencarian

## Tujuan

Pengunjung dapat menemukan dan membandingkan listing yang telah dipublikasikan tanpa harus login.

## Aktor dan alur utama

Pengunjung membuka daftar, mengisi kata kunci dan filter, meninjau hasil/pagination, membuka detail listing, atau menghapus filter. Loading, kosong, dan gagal memuat memiliki pesan dan tindakan yang jelas.

## Scope

### Termasuk
- Daftar publik, detail, kata kunci, filter harga/lokasi/fasilitas, sort yang didukung, pagination, empty/error/loading state, responsive UI, dan label waktu pembaruan jika datanya tersedia.
- Hanya listing status `approved` dan memenuhi aturan publikasi yang boleh dibaca melalui endpoint publik.

### Tidak termasuk
- Peta/rute, rekomendasi personal, chat, favorit tersimpan lintas perangkat, ulasan, dan pencarian berbayar.

## Aturan dan data

- Parameter filter divalidasi dan dikombinasikan secara konsisten; input pengguna tidak dirangkai menjadi SQL mentah.
- Harga dan periodenya ditampilkan secara eksplisit; nilai contoh tidak boleh dianggap data listing aktif.
- Pagination memiliki batas maksimum; sort hanya menerima daftar field/order yang diizinkan.
- Listing pending, rejected, archived, atau tidak memenuhi kebijakan publik tidak boleh bocor melalui list maupun detail publik.

## Kontrak API / integrasi

- Tautan ke `GET /properties`, `GET /properties/{propertyId}`, dan `GET /facilities` pada API Outline.
- Kontrak perlu menetapkan q, min/max price, area, facility IDs, sort, pagination, format error, dan perilaku detail non-publik.

## Acceptance criteria

- [ ] Pengunjung anonim dapat melihat hanya listing approved dan membuka detail approved.
- [ ] Pencarian kata kunci dan filter harga, area, serta gabungan fasilitas menghasilkan record yang memenuhi seluruh kriteria aktif.
- [ ] Parameter invalid/terlalu besar ditolak atau dinormalisasi sesuai kontrak; tidak menghasilkan query tak terbatas.
- [ ] Pagination/sorting deterministik dan mempertahankan filter aktif antarhalaman.
- [ ] Hasil kosong, loading, dan kegagalan API memberi status yang dapat dipahami serta opsi pemulihan yang sesuai.
- [ ] Layout dan kontrol dapat digunakan pada ponsel dan keyboard; informasi penting tidak hanya dibedakan oleh warna.

## Rencana validasi

- Unit test builder/query filter; integration test dengan variasi status listing dan batas pagination.
- API contract test untuk parameter invalid dan detail non-publik; e2e pencarian → detail → reset filter.
- Uji viewport mobile/desktop, keyboard, label form, alt text, dan error state.

## Dependensi dan pertanyaan terbuka

- SPEC-000 dan model data listing.
- Perlu keputusan periode harga, definisi area/lokasi, fasilitas katalog, status publikasi, dan sorting yang ditawarkan.
- Jumlah page size dan batas query ditentukan saat design/API refinement.

## Risiko dan batasan

- Jangan memasukkan mockup/data seed ke environment production.
- Geocoding dan jarak ke kampus tidak menjadi bagian spec ini.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Draft berdasarkan backlog dan API outline | Menunggu review |