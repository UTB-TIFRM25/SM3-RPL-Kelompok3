# SPEC-100 — Kelola User

**Status:** Implemented — menunggu review klien
**Fase:** 6c — Pengelolaan akun
**Pemilik kebutuhan:** Klien / Product Owner
**Tanggal diperbarui:** 2026-12-27
**Sumber:** Permintaan klien, DEC-015

## Tujuan

Admin dapat mengelola akun dari dashboard tanpa menjalankan perintah di server.

## Aktor dan alur utama

1. Admin membuka "Kelola user", lalu mencari atau menyaring berdasarkan role dan status.
2. Admin membuat akun. Sistem menampilkan password sementara satu kali.
3. Admin mengubah nama, email, atau role; menonaktifkan atau mengaktifkan akun; atau mereset password.
4. Pengguna dengan password sementara harus membuat password baru sebelum dapat memakai fitur lain.

## Scope

### Termasuk
- Daftar berhalaman, pencarian, filter, buat akun, edit nama/email, ganti role, nonaktifkan/aktifkan, reset password, dan pencatatan tindakan admin.

### Tidak termasuk
- Hapus akun dan tampilan riwayat (SPEC-110), izin rinci per fitur, dan pengiriman email.

## Aturan dan data

- Role: `seeker`, `owner`, `admin`. Selalu ada minimal satu admin aktif; admin terakhir tidak dapat dicabut atau dinonaktifkan.
- Admin tidak mengubah akunnya sendiri dari halaman ini; pakai "Akun saya" (SPEC-090).
- Admin terakhir terlindungi karena admin tidak dapat mengubah akunnya sendiri. Tindakan bersamaan antar-admin dikunci, dan akses pelaku diperiksa lagi setelah kunci didapat.
- Mengganti role akun `pending_owner` atau `rejected` membuatnya aktif. Persetujuan pemilik tetap melalui antrean SPEC-040.
- Hanya akun aktif yang dapat dinonaktifkan. Semua sesinya berakhir.
- Listing milik akun yang nonaktif atau bukan lagi pemilik tidak tampil di publik, dan tampil kembali bila aksesnya dipulihkan.
- Password sementara dibuat acak, tampil sekali, dan tidak dicatat. Reset mengakhiri semua sesi.
- `users.must_change_password` membatasi akun ke halaman ganti password; diperiksa di API.
- `user_events`: aktor, akun tujuan, tindakan, role lama/baru, dan waktu.

## Kontrak API / integrasi

- `GET /admin/accounts` (`q`, `role`, `status`, `page`, `limit`), `POST /admin/accounts`, `PATCH /admin/accounts/{id}`, `POST /admin/accounts/{id}/reset-password`.
- `GET` mengembalikan `role_counts` (mengikuti `q` dan `status`) dan `live_listings` per akun. `PATCH` hanya mengubah field yang dikirim: `name`, `email`, `role`, `status` (`active` atau `disabled`).
- `403` bukan admin atau password sementara belum diganti, `404` akun tidak ada, `409` akun sendiri, email terpakai, atau perubahan status yang tidak diizinkan.

## Acceptance criteria

- [x] Pencarian, filter, dan halaman menampilkan akun yang tepat; role lain ditolak API.
- [x] Akun baru dan akun yang direset wajib mengganti password sebelum memakai endpoint lain.
- [x] Admin aktif terakhir tidak dapat kehilangan akses, termasuk saat dua admin bertindak bersamaan.
- [x] Akun nonaktif langsung kehilangan akses dan listingnya hilang dari publik sampai diaktifkan.
- [x] Setiap tindakan tercatat tanpa password.

## Rencana validasi

- Tes API, migration, penguncian pada PostgreSQL, UI, dan E2E; tampilan pada empat lebar serta axe.

## Dependensi dan pertanyaan terbuka

- Bergantung pada SPEC-090.

## Risiko dan batasan

- Admin harus menyampaikan password sementara lewat jalur yang aman; Kostara tidak mengirimkannya.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 1.0 | 2026-12-27 | Scope awal; dipecah dari permintaan manajemen user. | Klien (DEC-015) |
| 1.1 | 2026-12-27 | Implementasi; kontrak API diperjelas dan aturan admin terakhir disederhanakan. | Menunggu review klien |
