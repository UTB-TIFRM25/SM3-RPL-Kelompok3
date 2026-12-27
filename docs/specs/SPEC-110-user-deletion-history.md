# SPEC-110 — Hapus User dan Riwayat Tindakan Admin

**Status:** Implemented — menunggu review klien
**Fase:** 6c — Pengelolaan akun
**Pemilik kebutuhan:** Klien / Product Owner
**Tanggal diperbarui:** 2026-12-27
**Sumber:** Permintaan klien, DEC-015

## Tujuan

Admin dapat menghapus akun tanpa meninggalkan listing yang tetap tayang, dan dapat melihat siapa melakukan apa terhadap akun.

## Aktor dan alur utama

1. Admin memilih "Hapus user", membaca dampaknya, lalu mengonfirmasi.
2. Akun tidak dapat dipakai lagi, sesinya berakhir, dan listingnya diarsipkan.
3. Admin membuka riwayat untuk melihat tindakan, pelaku, akun tujuan, dan waktunya.

## Scope

### Termasuk
- Hapus akun dengan konfirmasi dan riwayat tindakan admin berhalaman.

### Tidak termasuk
- Pemulihan akun terhapus, ekspor riwayat, dan penghapusan listing atau foto dari penyimpanan.

## Aturan dan data

- Nama, email, password, dan alasan penolakan dihapus permanen. Baris akun disamarkan sebagai "Akun dihapus" agar riwayat moderasi tetap utuh; emailnya dapat didaftarkan lagi.
- Semua listing milik akun diarsipkan dan nomor WhatsApp-nya dihapus.
- Admin tidak dapat menghapus akunnya sendiri; admin aktif terakhir tidak dapat dihapus.
- Akun terhapus tidak muncul pada daftar user. Riwayat menampilkannya sebagai "Akun dihapus".
- Persetujuan dan penolakan pemilik dari antrean SPEC-040 ikut dicatat.

## Kontrak API / integrasi

- `DELETE /admin/accounts/{id}`: `204`; `404` tidak ada, `409` akun sendiri. Admin terakhir terlindungi seperti pada SPEC-100.
- `GET /admin/account-events` (`page`, `limit`), terbaru lebih dulu.
- Perubahan listing yang sedang berjalan saat akunnya dihapus ditolak dengan `403`.

## Acceptance criteria

- [x] Akun terhapus tidak dapat masuk, sesinya berakhir, dan emailnya dapat dipakai lagi.
- [x] Listingnya diarsipkan, hilang dari publik, dan tidak menyimpan nomor WhatsApp.
- [x] Riwayat moderasi listing tetap terbaca.
- [x] Riwayat menampilkan setiap tindakan SPEC-100 dan SPEC-110 tanpa password atau data akun terhapus.

## Rencana validasi

- Tes API, penghapusan bersamaan dengan perubahan listing pada PostgreSQL, UI, dan E2E; tampilan pada empat lebar serta axe.

## Dependensi dan pertanyaan terbuka

- Bergantung pada SPEC-100.

## Risiko dan batasan

- Penghapusan tidak dapat dibatalkan. Untuk pemblokiran sementara, pakai nonaktifkan (SPEC-100).

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 1.0 | 2026-12-27 | Scope awal; dipecah dari permintaan manajemen user. | Klien (DEC-015) |
| 1.1 | 2026-12-27 | Implementasi; perilaku saat penghapusan bersamaan dengan perubahan listing diperjelas. | Menunggu review klien |
