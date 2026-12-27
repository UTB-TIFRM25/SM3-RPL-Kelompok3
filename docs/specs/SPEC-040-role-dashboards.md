# SPEC-040 — Dashboard Berdasarkan Role

**Status:** Verified
**Fase:** 5 — Dashboard role pengelola
**Pemilik kebutuhan:** Klien / Product Owner
**Tanggal diperbarui:** 2026-12-27
**Sumber:** KOS-001–003, KOS-008, SPEC-020, SPEC-030, DEC-009

## Tujuan

Memisahkan alur pengelolaan owner dan admin dari halaman pencarian agar setiap role memahami area kerja dan tindakan yang tersedia.

## Aktor dan alur utama

Pengguna memakai satu form login dan sesi yang sama. Setelah autentikasi, seeker kembali ke pencarian, owner menuju `/owner`, dan admin menuju `/admin`. Owner yang masih menunggu persetujuan diarahkan ke `/owner` untuk melihat statusnya. Admin tahap awal memeriksa akun owner pending dan dapat menyetujuinya.

## Scope

### Termasuk
- Route dan workspace terpisah untuk owner (`/owner`) dan admin (`/admin`), dengan navigasi kembali ke pencarian.
- Login bersama; pengarahan pengguna berdasarkan role/status setelah login dan pemulihan sesi.
- Memindahkan workspace listing owner yang ada dari dialog akun ke halaman owner, tanpa mengubah kemampuan CRUD SPEC-030.
- Halaman owner pending yang menjelaskan bahwa akses pengelolaan menunggu persetujuan admin.
- Dashboard admin tahap awal untuk melihat daftar akun owner pending dan menyetujui akun melalui operasi approval yang tersedia.
- UI route guard, loading/error/empty/success state, serta aksesibilitas dan layout responsif.

### Tidak termasuk
- Moderasi listing (SPEC-050) serta pengelolaan semua akun dan riwayatnya (SPEC-100, SPEC-110).
- Login/credential terpisah untuk admin dan owner, pendaftaran admin, atau perubahan mekanisme autentikasi.
- Perubahan kebijakan verifikasi owner atau bukti apa yang harus diperiksa admin sebelum approval.

## Aturan dan data

- Role dan status akun tetap mengikuti SPEC-020; UI tidak menjadi batas keamanan.
- Hanya owner aktif dapat mengelola listing. Owner pending hanya melihat status persetujuan.
- Hanya admin dapat membaca antrean owner pending dan menyetujui akun. Server tetap memvalidasi role.
- Seeker tidak dapat membuka workspace owner/admin; pengguna tanpa sesi diminta login melalui alur bersama.
- Setelah persetujuan berhasil, status akun menjadi `active` sesuai kontrak SPEC-020.

## Kontrak API / integrasi

- Tetap menggunakan `POST /admin/users/{userId}/approve-owner` untuk persetujuan akun.
- Dashboard memakai `GET /admin/users?role=owner&status=pending_owner` untuk membaca owner pending; response hanya mengembalikan `id`, `name`, `email`, dan `status`.
- Owner workspace menggunakan kontrak API SPEC-030 yang sudah ada. Tidak ada perubahan model autentikasi atau skema sesi.

## Acceptance criteria

- [x] Login memakai satu form dan sesi; seeker kembali ke discovery, owner menuju `/owner`, dan admin menuju `/admin`.
- [x] Setelah refresh, sesi yang valid mengarahkan pengguna ke area role yang sama tanpa meminta login ulang.
- [x] Pengguna anonim tidak dapat melihat konten dashboard; setelah login diarahkan berdasarkan role, bukan parameter redirect eksternal.
- [x] Route `/owner` hanya menampilkan CRUD untuk owner aktif; owner pending melihat status approval tanpa kontrol CRUD.
- [x] Konten workspace owner berada di halaman `/owner`, bukan di dialog akun pada halaman discovery; alur listing SPEC-030 tetap berfungsi.
- [x] Route `/admin` hanya dapat diakses role admin dan menampilkan daftar owner pending dengan field yang disepakati.
- [x] Admin dapat menyetujui akun owner dari dashboard; status berubah menjadi active dan akun hilang dari antrean pending atau statusnya diperbarui.
- [x] Seeker, owner, dan pengguna anonim yang mencoba route admin tidak memperoleh data; akses ditolak oleh API juga, bukan hanya disembunyikan UI.
- [x] Kegagalan memuat, menyetujui, atau menolak akun menampilkan error yang jelas dan tidak memberi kesan aksi berhasil.
- [x] Alur login, route guard, pending/active owner, approval admin, keyboard navigation, dan layout mobile diuji.

## Rencana validasi

- Unit/UI tests untuk redirect setelah login dan pemulihan sesi bagi seeker, owner aktif, owner pending/rejected, dan admin.
- API integration tests untuk daftar owner pending, approval, rejection, dan resubmit; uji penolakan role non-admin serta request anonim.
- E2E: owner pending melihat status, admin menyetujui atau menolak akun, owner rejected memperbarui profil dan mengirim ulang, lalu kembali masuk antrean pending.
- Uji manual desktop/mobile dan navigasi keyboard.

## Dependensi dan pertanyaan terbuka

- SPEC-020 dan SPEC-030 berstatus Verified dan sudah merge ke `main`.
- Kontrak endpoint daftar owner pending disetujui klien dan dicatat pada API Outline.
- Kebijakan substantif untuk memverifikasi owner tidak termasuk scope; admin menggunakan keputusan manual sesuai proses yang berlaku.
- SPEC-050 menangani moderasi listing secara terpisah setelah kebijakan moderasi disetujui.

## Amendment v0.7 — penolakan dan pengajuan ulang owner

Amendment v0.7 disetujui klien pada 2026-12-23. Dashboard role dan approval yang sudah ada telah diverifikasi pada versi 0.5.

### Perilaku yang disetujui
- Admin dapat menolak akun owner yang masih `pending_owner`; alasan opsional ditampilkan kepada owner bila diisi.
- Alasan dibatasi hingga 500 karakter. Catatan terakhir dihapus saat owner mengirim ulang; riwayat penolakan terpisah tidak disimpan.
- Penolakan memberi status akun `rejected`. Owner tetap dapat login dan melihat status/alasan, tetapi tidak dapat mengakses CRUD listing.
- Owner rejected dapat mengubah nama/email dan mengirim ulang dengan satu aksi atomik menggunakan akun yang sama. Harus ada perubahan nama atau email sebelum pengajuan ulang berhasil.
- Perubahan email meminta password saat ini, menormalisasi email, menolak email duplikat, dan langsung berlaku tanpa verifikasi alamat email baru. Password tidak dapat diubah dari alur ini.
- Pengiriman ulang mengubah status menjadi `pending_owner`, menghapus alasan terakhir, dan memasukkan akun kembali ke antrean admin.
- Model data: status akun bertambah menjadi `rejected`, dengan kolom alasan penolakan nullable. Tidak ada riwayat alasan terpisah.

### Kontrak API
- `POST /admin/users/{userId}/reject-owner`: admin + CSRF; menerima alasan opsional maksimal 500 karakter dan hanya menolak owner berstatus `pending_owner`.
- `PATCH /users/me` tetap memperbarui nama tampilan seperti sebelumnya bagi akun lain; owner rejected mengubah profil melalui pengajuan ulang atomik.
- `POST /owner/account/resubmit`: menerima nama/email baru dan password saat ini bila email berubah; secara atomik memperbarui profil dan mengubah status ke `pending_owner`.

### Acceptance criteria amendment
- [x] Admin dapat menolak hanya owner pending; alasan opsional maksimal 500 karakter, dan alasan yang disimpan dapat dibaca oleh owner terkait.
- [x] Owner rejected dapat login dan melihat status/alasan, tetapi akses ke semua endpoint CRUD owner ditolak server-side.
- [x] Owner rejected dapat mengirim perubahan nama/email dan pengajuan ulang dalam satu aksi; perubahan email memerlukan password saat ini.
- [x] Pengajuan ulang tanpa perubahan nama/email ditolak; perubahan email duplikat atau password saat ini yang salah tidak mengubah profil/status.
- [x] Pengajuan ulang yang valid menyimpan perubahan profil dan status `pending_owner` secara atomik.
- [x] Setelah pengajuan ulang, catatan alasan terakhir dihapus dan owner kembali muncul pada antrean admin; tidak ada riwayat alasan terpisah.
- [x] Penolakan, perubahan profil, dan pengajuan ulang memakai otorisasi server-side dan CSRF; kegagalan menampilkan error yang jelas tanpa memberi kesan seolah berhasil.

### Keputusan yang masih menunggu klien
- Tidak ada. Acceptance criteria amendment v0.7 siap diimplementasikan pada branch SPEC-040.

## Amendment v1.1 — tata letak dashboard admin

Diminta klien pada 2026-12-23. Tidak mengubah API, data, atau hak akses.

- [x] `/admin` memakai sidebar menu di kiri, headbar (judul halaman, "Jelajahi kos", akun, keluar), dan konten selebar sisa halaman; pada layar ≤800px sidebar tertutup dan dibuka lewat tombol menu (v1.6).
- [x] Menu sidebar berisi fungsi yang sudah ada: "Persetujuan owner" (dengan jumlah pending). Menu moderasi ditambahkan bersama SPEC-050.
- [x] Tiap akun pending hanya menampilkan tombol "Setujui" dan "Tolak"; "Tolak" membuka pop-up untuk mengisi alasan (tetap opsional) dan akun baru ditolak setelah dikonfirmasi. "Batal" atau Escape menutup pop-up tanpa menolak; jika gagal, pop-up dan isian tetap ada beserta pesan error.
- [x] "Jelajahi kos" dari dashboard owner/admin membuka discovery dan pencarian tetap dapat dipakai; login dan kunjungan langsung ke `/` tetap mengarah ke dashboard role.

## Amendment v1.3 — desain dashboard admin

Diminta klien pada 2026-12-23; pilihan desain diserahkan kepada implementer. Tidak mengubah API, data, atau hak akses.

- [x] Banner menampilkan jumlah pemilik yang menunggu beserta ilustrasi rumah kos; satu jendela menyala untuk tiap pengajuan (hingga 15) dan padam setelah pengajuan diputuskan.
- [x] Antrean, tombol "Muat ulang", dan penjelasan akibat tiap keputusan tersedia pada satu halaman; loading, error, dan kondisi kosong tetap dibedakan.
- [x] Pop-up penolakan menampilkan nama dan email akun yang akan ditolak.
- [x] Tata letak tidak overflow pada lebar 1366, 900, 390, dan 320px; animasi mengikuti preferensi reduced motion.

## Amendment v1.4 — desain dan alur dashboard pemilik

Diminta klien pada 2026-12-23. Tidak mengubah API, data, hak akses, atau syarat submit SPEC-030.

- [x] `/owner` memakai kerangka yang sama dengan `/admin`: sidebar, headbar, dan konten penuh, termasuk untuk akun pending dan rejected.
- [x] Setiap listing ditampilkan dengan gambar bangunan: satu jendela per kamar (hingga 20) dengan warna sesuai status kamar; jumlah lengkap tertulis di sampingnya. Kamar yang tidak dipakai tidak digambar.
- [x] Pengelolaan listing terbagi menjadi Info kos, Kamar, dan Foto. Setelah draft tersimpan, pemilik diarahkan ke Kamar; isian yang belum disimpan tetap ada saat berpindah bagian.
- [x] Daftar kesiapan menunjukkan syarat yang belum terpenuhi dan membuka bagian terkait. Tombol kirim aktif jika syarat terpenuhi dan info kos sudah disimpan; server tetap memvalidasi.
- [x] Status listing dan kamar ditampilkan dalam bahasa Indonesia; pengarsipan meminta konfirmasi.
- [x] Tata letak tidak overflow pada lebar 1366, 900, 390, dan 320px.

## Amendment v1.6 — sidebar di layar kecil

Diminta klien pada 2026-12-27. Berlaku untuk dashboard admin, pemilik, dan Akun saya. Tidak mengubah API, data, atau hak akses.

- [x] Pada layar ≤800px menu tertutup secara default. Header hanya berisi tombol menu dan judul halaman; jumlah pekerjaan yang menunggu admin tetap terlihat di tombol menu.
- [x] Tombol menu membuka sidebar dari kiri berisi menu, "Jelajahi kos", akun, dan "Keluar".
- [x] Sidebar tertutup setelah memilih menu, menekan tombol tutup atau Escape, atau mengetuk area di luarnya.
- [x] Tata letak desktop tidak berubah.

## Risiko dan batasan

- Route guard frontend hanya meningkatkan UX; semua data dan aksi tetap harus dilindungi server-side.
- Menampilkan data berlebihan di antrean admin meningkatkan paparan informasi pribadi; endpoint dibatasi ke field minimum yang disetujui.
- Menu admin lain diatur oleh spec-nya sendiri: moderasi listing (SPEC-050), Kelola user (SPEC-100), dan Riwayat akun (SPEC-110).

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-23 | Draft portal role terpisah, login bersama, dan dashboard admin untuk persetujuan owner; menunggu persetujuan acceptance criteria dan kontrak endpoint antrean | Menunggu review |
| 0.2 | 2026-12-23 | Scope, acceptance criteria, route role, dan endpoint daftar owner pending disetujui; implementasi ditahan sampai SPEC-020 dan SPEC-030 selesai serta merge. | Klien |
| 0.3 | 2026-12-23 | SPEC-020 dan SPEC-030 telah Verified dan merge; dependency gate selesai tanpa perubahan scope, SPEC-040 siap diimplementasikan. | Analyst/QA |
| 0.4 | 2026-12-23 | Implementasi dashboard role dan antrean persetujuan owner selesai; semua acceptance criteria memiliki bukti tes, menunggu review sebelum Verified. | Analyst/QA |
| 0.5 | 2026-12-23 | Review implementasi dan validasi ulang lulus; SPEC-040 Verified. Batasan pengujian dicatat di implementation log. | QA |
| 0.6 | 2026-12-23 | Mengusulkan penolakan akun owner dan pengajuan ulang berdasarkan arahan klien; menunggu keputusan email, syarat pengajuan ulang, dan batas alasan. Baseline v0.5 telah Verified. | Menunggu persetujuan klien |
| 0.7 | 2026-12-23 | Klien menyetujui penolakan dengan alasan opsional (maks. 500 karakter), status `rejected` yang tetap dapat login, edit nama/email (email perlu konfirmasi password saat ini tanpa verifikasi alamat baru), perubahan minimal sebelum pengajuan ulang, dan penghapusan alasan tanpa riwayat saat kirim ulang. | Klien |
| 0.8 | 2026-12-23 | Amendment v0.7 siap diimplementasikan; acceptance criteria tambahan menjadi scope aktif SPEC-040. | Klien |
| 0.9 | 2026-12-23 | Klien memilih satu aksi atomik untuk mengubah nama/email dan mengirim ulang, tanpa menyimpan snapshot profil sementara. | Klien |
| 1.0 | 2026-12-23 | Implementasi penolakan dan pengajuan ulang lulus tes API, UI, migration, dan E2E; seluruh acceptance criteria SPEC-040 terpenuhi. | QA |
| 1.1 | 2026-12-23 | Tata letak dashboard admin menjadi sidebar + headbar + konten penuh; alasan penolakan diisi lewat pop-up; perbaikan link "Jelajahi kos" yang selalu kembali ke dashboard. | Klien (permintaan tata letak); perbaikan link menunggu review |
| 1.2 | 2026-12-23 | Klien menerima amendment v1.1, termasuk perbaikan link "Jelajahi kos"; seluruh acceptance criteria memiliki bukti tes dan SPEC-040 ditandai Verified. | Klien |
| 1.3 | 2026-12-23 | Desain ulang visual dashboard admin: banner rumah kos, antrean, panduan keputusan, sidebar terang, dan pop-up penolakan. | Klien (permintaan); hasil diterima 2026-12-23 |
| 1.4 | 2026-12-23 | Desain ulang tampilan dan alur dashboard pemilik: kerangka bersama admin, gambar bangunan per listing, tiga bagian pengelolaan, daftar kesiapan, dan konfirmasi arsip. | Klien (permintaan); hasil diterima 2026-12-23 |
| 1.5 | 2026-12-27 | Batas scope dirujuk ke spec yang sudah tersedia; tanpa perubahan perilaku. | Penyelarasan dokumen |
| 1.6 | 2026-12-27 | Menu dashboard di layar kecil menjadi sidebar yang tertutup secara default. | Klien (permintaan); hasil menunggu review |
