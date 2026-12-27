# Implementation Logs — Kostara

Folder ini menyimpan riwayat implementasi append-only per `SPEC-NNN`. Log bukan pengganti Git, test report, atau decision log; isinya membuat hubungan antara scope yang disetujui, perubahan aktual, bukti validasi, dan pekerjaan lanjutan mudah ditinjau.

## Index

| Spec | Log | Status |
|---|---|---|
| SPEC-000 | [Fondasi aplikasi](SPEC-000.md) | Verified |
| SPEC-010 | [Penemuan kos publik](SPEC-010.md) | Verified |
| SPEC-020 | [Akun dan kontrol akses](SPEC-020.md) | Verified |
| SPEC-030 | [Pengelolaan listing pemilik](SPEC-030.md) | Verified |
| SPEC-040 | [Dashboard berdasarkan role](SPEC-040.md) | Verified |
| SPEC-050 | [Moderasi dan audit](SPEC-050.md) | Verified |
| SPEC-060 | [Hardening dan pilot](SPEC-060.md) | Deferred |
| SPEC-070 | [Fitur lanjutan](SPEC-070.md) | Deferred |
| SPEC-080 | [Kontak pemilik lewat WhatsApp](SPEC-080.md) | Verified |
| SPEC-090 | [Akun saya](SPEC-090.md) | Verified |
| SPEC-100 | [Kelola user](SPEC-100.md) | Verified |
| SPEC-110 | [Hapus user dan riwayat tindakan admin](SPEC-110.md) | Verified |
| SPEC-120 | [Lokasi di peta dan pencarian terdekat](SPEC-120.md) | Implemented |

## Kapan dan bagaimana mengisi

- Sebelum coding: pastikan spec berstatus `Ready`, catat link/ID task, tanggal mulai, implementer, dan blocker. Jangan membuat entri implementasi sebelum perubahan benar-benar dilakukan.
- Setelah satu rangkaian perubahan yang bisa direview: append satu entri; jangan menimpa entri lama. Perubahan kecil yang berkaitan boleh dicatat bersama.
- Catat `SPEC-NNN`, ringkasan, file/area terdampak, acceptance criteria terkait, keputusan/perubahan scope, validasi yang benar-benar dijalankan beserta hasilnya, gap/risiko, dan langkah berikutnya.
- Jika tes belum dijalankan atau gagal, tulis eksplisit. Jangan menulis “lulus” tanpa perintah dan hasil aktual.
- Saat implementasi selesai: tautkan commit/PR jika ada, tandai criteria yang terpenuhi, rangkum regression/security checks, dan minta reviewer. Status `Verified` hanya setelah reviewer menyetujui bukti.
- Perubahan scope harus lebih dulu disepakati dan dimasukkan ke riwayat spec; keputusan lintas fitur juga masuk decision log. Perbarui API/Data Model jika kontraknya berubah.
- Jangan memasukkan secret, token, data pribadi, atau dump produksi ke log.

Gunakan [template entry](templates/implementation-log-template.md). Jika suatu spec belum disentuh, pertahankan status `Not started`; catatan awal di file log hanya menandai bahwa belum ada bukti implementasi.
