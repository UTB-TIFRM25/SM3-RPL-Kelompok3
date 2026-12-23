# SPEC-040 — Dashboard Berdasarkan Role

**Status:** Verified
**Fase:** 5 — Dashboard role pengelola
**Pemilik kebutuhan:** Klien / Product Owner
**Tanggal diperbarui:** 2026-12-23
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
- Moderasi listing (SPEC-050), audit dashboard, atau pengelolaan semua akun/role.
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
- [x] Kegagalan memuat atau menyetujui akun menampilkan error yang jelas dan tidak memberi kesan seolah approval berhasil.
- [x] Alur login, route guard, pending/active owner, approval admin, keyboard navigation, dan layout mobile diuji.

## Rencana validasi

- Unit/UI tests untuk redirect setelah login dan pemulihan sesi bagi seeker, owner aktif, owner pending, dan admin.
- API integration tests untuk daftar owner pending dan approval; uji penolakan role non-admin serta request anonim.
- E2E: owner pending melihat status, admin menyetujui akun, lalu owner masuk ke workspace aktif; seeker tetap pada discovery.
- Uji manual desktop/mobile dan navigasi keyboard.

## Dependensi dan pertanyaan terbuka

- SPEC-020 dan SPEC-030 berstatus Verified dan sudah merge ke `main`.
- Kontrak endpoint daftar owner pending disetujui klien dan dicatat pada API Outline.
- Kebijakan substantif untuk memverifikasi owner tidak termasuk scope; admin menggunakan keputusan manual sesuai proses yang berlaku.
- SPEC-050 menangani moderasi listing secara terpisah setelah kebijakan moderasi disetujui.

## Risiko dan batasan

- Route guard frontend hanya meningkatkan UX; semua data dan aksi tetap harus dilindungi server-side.
- Menampilkan data berlebihan di antrean admin meningkatkan paparan informasi pribadi; endpoint dibatasi ke field minimum yang disetujui.
- Scope admin saat ini hanya persetujuan owner; jangan menganggap portal ini mencakup moderasi listing.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-23 | Draft portal role terpisah, login bersama, dan dashboard admin untuk persetujuan owner; menunggu persetujuan acceptance criteria dan kontrak endpoint antrean | Menunggu review |
| 0.2 | 2026-12-23 | Scope, acceptance criteria, route role, dan endpoint daftar owner pending disetujui; implementasi ditahan sampai SPEC-020 dan SPEC-030 selesai serta merge. | Klien |
| 0.3 | 2026-12-23 | SPEC-020 dan SPEC-030 telah Verified dan merge; dependency gate selesai tanpa perubahan scope, SPEC-040 siap diimplementasikan. | Analyst/QA |
| 0.4 | 2026-12-23 | Implementasi dashboard role dan antrean persetujuan owner selesai; semua acceptance criteria memiliki bukti tes, menunggu review sebelum Verified. | Analyst/QA |
| 0.5 | 2026-12-23 | Review implementasi dan validasi ulang lulus; SPEC-040 Verified. Batasan pengujian dicatat di implementation log. | QA |
