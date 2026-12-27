# SPEC-090 — Akun Saya

**Status:** Implemented — menunggu review klien
**Fase:** 6c — Pengelolaan akun
**Pemilik kebutuhan:** Klien / Product Owner
**Tanggal diperbarui:** 2026-12-27
**Sumber:** Permintaan klien, DEC-015

## Tujuan

Pencari, pemilik, dan admin dapat mengubah data akun dan password sendiri dari satu halaman yang sama.

## Aktor dan alur utama

1. Pengguna membuka menu "Akun saya" pada dashboard, atau dari jendela akun di halaman awal.
2. Pengguna mengubah nama atau email. Perubahan email meminta password saat ini.
3. Pengguna mengganti password dengan mengisi password saat ini dan password baru. Sesi di perangkat lain berakhir; sesi ini tetap aktif.

## Scope

### Termasuk
- Halaman `/akun` dalam kerangka dashboard untuk ketiga role, termasuk pencari yang sebelumnya tidak memiliki dashboard.
- Ubah nama, email, dan password sendiri.

### Tidak termasuk
- Tindakan admin terhadap akun lain (SPEC-100, SPEC-110), lupa password lewat email, verifikasi email, dan foto profil.

## Aturan dan data

- Password baru 12–128 karakter dan harus berbeda dari password saat ini.
- Pemeriksaan password saat ini dibatasi lima kali per menit per akun.
- Email dinormalisasi dan harus unik; berlaku langsung tanpa verifikasi, sama seperti DEC-010.
- Pemilik berstatus `rejected` tetap mengubah nama/email lewat pengajuan ulang (SPEC-040), tetapi dapat mengganti password.
- Tidak ada perubahan skema database.

## Kontrak API / integrasi

- `PATCH /users/me`: `name`, serta `email` dan `current_password` opsional. Password salah `403`, email terpakai `409`.
- `POST /users/me/password`: `current_password`, `new_password`; `204` bila berhasil, `403` password salah, `422` password baru tidak valid atau sama.

## Acceptance criteria

- [x] Ketiga role memiliki menu "Akun saya"; pengunjung yang belum masuk diminta masuk.
- [x] Nama dapat diubah tanpa password; email memerlukan password saat ini dan menolak email yang sudah dipakai.
- [x] Setelah password diganti, password lama tidak berlaku, sesi lain berakhir, dan sesi ini tetap aktif.
- [x] Percobaan password dibatasi dan password tidak muncul pada respons maupun log.
- [x] Halaman dapat dipakai pada 1366, 900, 390, dan 320px dengan keyboard.

## Rencana validasi

- Tes API untuk aturan di atas, tes UI, E2E pencari, serta axe dan overflow pada empat lebar.

## Dependensi dan pertanyaan terbuka

- SPEC-020 dan SPEC-040. Tidak ada pertanyaan yang menahan implementasi.

## Risiko dan batasan

- Tanpa verifikasi, salah ketik email membuat pengguna harus masuk memakai email yang salah tersebut.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 1.0 | 2026-12-27 | Scope awal; dipecah dari permintaan manajemen user. | Klien (DEC-015) |
| 1.1 | 2026-12-27 | Desain ulang halaman dengan ilustrasi pintu kamar dan penjelasan dampak di samping tiap form; aturan dan API tidak berubah. | Klien (permintaan); hasil menunggu review |
