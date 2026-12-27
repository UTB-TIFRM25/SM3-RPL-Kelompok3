# SPEC-080 — Kontak Pemilik lewat WhatsApp

**Status:** Verified
**Fase:** 6b — Kontak sebelum pilot
**Pemilik kebutuhan:** Klien / Product Owner
**Tanggal diperbarui:** 2026-12-27
**Sumber:** KOS-016, FR-11, DEC-013

## Tujuan

Pencari dapat bertanya langsung kepada pengelola kos tanpa Kostara perlu menyediakan chat sendiri.

## Aktor dan alur utama

1. Pemilik mengisi satu nomor WhatsApp pada info kos.
2. Admin melihat nomor tersebut saat meninjau listing.
3. Pencari membuka detail kos. Jika sudah masuk, tersedia tombol yang membuka WhatsApp dengan pesan awal berisi nama kos.
4. Pencari yang belum masuk diminta masuk; setelah berhasil, detail kos yang sama tetap terbuka dan nomornya tampil.

## Scope

### Termasuk
- Satu nomor per listing, validasi nomor seluler Indonesia, tombol WhatsApp, dan pembatasan akses nomor.

### Tidak termasuk
- Chat internal, verifikasi kepemilikan nomor, nomor luar Indonesia, notifikasi, dan statistik klik.

## Aturan dan data

- `properties.contact_phone` disimpan sebagai angka berawalan `628`. Input `08…`, `628…`, dan `+62 8…` dengan spasi atau tanda hubung diterima.
- Nomor hanya dikirim kepada akun aktif yang sudah masuk, sama seperti alamat lengkap. Pengunjung anonim hanya mengetahui apakah nomor tersedia.
- Nomor wajib ada sebelum listing dikirim atau disetujui. Draft boleh belum mengisinya. Listing yang sudah tayang tanpa nomor tetap tayang.
- Mengubah nomor pada listing yang tayang memicu tinjau ulang, seperti info kos lainnya (DEC-005).
- Audit hanya mencatat nama field, bukan nomornya.

## Kontrak API / integrasi

- `contact_phone` pada payload dan respons `/owner/properties`; nomor tidak valid memberi `422`.
- `GET /properties/{id}` menambah `has_contact` dan `contact_phone` (`null` untuk anonim). Daftar listing tidak memuat keduanya.
- WhatsApp dibuka melalui tautan `https://wa.me/`; tidak ada integrasi server.

## Acceptance criteria

- [x] Pemilik dapat menyimpan dan mengubah nomor; format umum dinormalisasi dan nomor tidak valid ditolak.
- [x] Listing tanpa nomor tidak dapat dikirim atau disetujui, dan nomor tidak dapat dikosongkan saat listing ditinjau atau tayang.
- [x] Anonim tidak menerima nomor dari API mana pun, tetapi diberi jalan untuk masuk.
- [x] Setelah masuk dari detail kos, pengguna tetap berada di detail yang sama dan dapat membuka WhatsApp dengan pesan yang menyebut nama kos.
- [x] Pengguna diberi tahu bahwa percakapan berlangsung di luar Kostara.
- [x] Listing tanpa nomor menampilkan keterangan, bukan tombol yang tidak berfungsi.

## Rencana validasi

- Tes API untuk normalisasi, akses, syarat kirim/setujui, dan migration; tes UI dan E2E untuk alur masuk dari detail.
- Pemeriksaan tampilan pada 1366, 900, 390, dan 320px serta axe.

## Dependensi dan pertanyaan terbuka

- SPEC-010, 020, 030, dan 050 sudah `Verified`.
- Kewajiban mengisi nomor diusulkan saat implementasi agar setiap listing baru dapat dihubungi; diterima klien bersama hasil review 2026-12-27.

## Risiko dan batasan

- Akun pencari langsung aktif, sehingga orang yang berniat buruk masih dapat mendaftar lalu mengumpulkan nomor. Batasi laju akses detail pada SPEC-060 bila diperlukan.
- Kostara tidak memastikan nomor tersebut benar milik pemilik; admin memeriksanya secara manual.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 1.0 | 2026-12-27 | Kontak eksternal dipisahkan dari SPEC-070: tombol WhatsApp, satu nomor per listing, hanya untuk pengguna yang sudah masuk. | Klien (DEC-013; hasil diterima 2026-12-27) |
