# Outline API

Diselaraskan dengan implementasi pada 2026-12-27. Skema OpenAPI yang dihasilkan aplikasi tersedia di `/openapi.json` pada API. Endpoint yang belum diimplementasikan hanya ada pada bagian 6.

Endpoint belum memakai prefix versi. Browser memanggil `/api/<endpoint>`; Nginx (atau proxy Vite) melepas prefix `/api` sebelum meneruskan ke API.

## 1. Konvensi
- JSON untuk request/response kecuali upload foto, yang mengirim isi file mentah dengan header `Content-Type`, `X-Photo-Filename`, dan `X-Photo-Alt` (opsional).
- Gunakan HTTP status yang sesuai: `200`, `201`, `204`, `401`, `403`, `404`, `409`, `413`, `422`, `429`, `502`, `503`.
- Error memakai format bawaan FastAPI: `detail` berupa teks, atau daftar kesalahan field pada `422` validasi. Pesan masih berbahasa Inggris dan belum memiliki `request_id`.
- Endpoint privat harus memeriksa autentikasi, role, dan ownership.
- Pagination memakai `page`/`limit`.
- `GET /health` (publik) memberi `200` bila database siap dan `503` bila tidak.
- Filter hanya menerima parameter yang didukung; validasi batas harga dan input.

## 2. Akun
| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| POST | `/auth/register` | Publik | Membuat akun seeker atau owner pending; role admin dilarang |
| POST | `/auth/login` | Publik | Membuat sesi cookie server-side |
| POST | `/auth/logout` | Pengguna login | Menghapus sesi aktif dan cookie |
| GET | `/auth/csrf` | Pengguna login | Mengambil token CSRF untuk sesi aktif |
| GET | `/users/me` | Pengguna login | Profil pengguna saat ini |
| PATCH | `/users/me` | Pengguna login | Memperbarui nama, serta email dengan `current_password`; owner rejected harus memakai endpoint pengajuan ulang |
| POST | `/users/me/password` | Pengguna login | Mengganti password dan mengakhiri sesi lain |
| GET | `/admin/users?role=owner&status=pending_owner` | Admin | Mengembalikan akun owner pending dengan field `id`, `name`, `email`, `status` |
| POST | `/admin/users/{userId}/approve-owner` | Admin | Mengaktifkan akun pemilik pending |
| POST | `/admin/users/{userId}/reject-owner` | Admin | Menolak owner pending; alasan opsional, maksimal 500 karakter |
| GET | `/admin/accounts` | Admin | Daftar akun; `q`, `role`, `status`, `page`, `limit`; menyertakan jumlah per role |
| POST | `/admin/accounts` | Admin | Membuat akun aktif; password sementara dikembalikan satu kali |
| PATCH | `/admin/accounts/{userId}` | Admin; bukan akun sendiri | Mengubah nama, email, role, atau status `active`/`disabled` |
| POST | `/admin/accounts/{userId}/reset-password` | Admin; bukan akun sendiri | Membuat password sementara dan mengakhiri semua sesi akun |
| DELETE | `/admin/accounts/{userId}` | Admin; bukan akun sendiri | Menyamarkan akun, mengarsipkan listingnya, dan menghapus nomor WhatsApp-nya |
| GET | `/admin/account-events` | Admin | Riwayat tindakan terhadap akun; `page`, `limit` (default 30, maksimum 50); terbaru lebih dulu |
| POST | `/owner/account/resubmit` | Owner rejected | Secara atomik memperbarui nama/email dan mengirim ulang; perubahan email memerlukan password saat ini |

Akun yang dihapus tidak dapat login, tidak muncul pada `/admin/accounts`, dan memberi `404`. Emailnya dapat didaftarkan lagi. Pada riwayat namanya "Akun dihapus" dan emailnya `null`.

Akun dengan `must_change_password` hanya dapat memakai `GET /users/me`, `GET /auth/csrf`, `POST /auth/logout`, dan `POST /users/me/password`; endpoint lain yang memerlukan login memberi `403`.

Sesi menggunakan cookie `HttpOnly`, `SameSite=Lax`, dan `Secure` di luar development; token opaque hanya disimpan dalam bentuk hash dan berakhir setelah 12 jam. Mutasi terautentikasi memerlukan header `X-CSRF-Token` dan Origin same-origin. Per menit: login 5 kali per email, register 10 kali per alamat IP, dan pemeriksaan password saat ini 5 kali per akun; selebihnya `429`.

## 3. Pencarian dan listing publik
| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| GET | `/properties` | Publik | Daftar listing approved; hanya area kasar, tidak pernah alamat lengkap |
| GET | `/properties/{propertyId}` | Publik; alamat lengkap hanya akun `active` login | Detail listing approved; alamat lengkap hanya untuk sesi akun aktif, dengan `Cache-Control: private, no-store` |
| GET | `/facilities` | Publik | Katalog fasilitas filter |
| GET | `/areas` | Publik | Saran area untuk `q` (minimal 3 huruf), lengkap dengan titiknya |

Parameter pencarian:
- `q`: kata kunci.
- `min_price`, `max_price`: rentang harga; listing cocok bila setidaknya satu tipe kamar memiliki harga yang masuk rentang.
- `price_period`: `day`, `week`, atau `month`; satu periode berlaku untuk seluruh tipe kamar properti, dan wajib dengan rentang harga.
- `area`: lokasi/area.
- `facility_ids`: fasilitas yang harus tersedia; parameter berulang menggunakan semantik AND.
- `page`, `limit`: pagination; page mulai dari 1, limit default 12 dan maksimum 24.
- `lat`, `lng`: titik pencarian, selalu dikirim berpasangan; item hasil lalu memuat `distance_km` (garis lurus dari lokasi perkiraan).
- `radius_km`: `1`, `3`, `5`, atau `10`; memerlukan `lat` dan `lng`. Listing tanpa titik tidak ikut.
- `sort`: `newest` (default), `price_asc`, `price_desc`, atau `distance` (memerlukan `lat` dan `lng`); `price_period` wajib untuk sorting harga agar nominal per hari/minggu/bulan tidak dibandingkan lintas periode. ID menjadi tie-breaker deterministik.

Jangan menerima nama kolom SQL mentah dari parameter `sort`.

Endpoint publik hanya membaca listing berstatus `approved` yang pemiliknya aktif, atau data demo tanpa pemilik. Detail listing dengan status lain dan ID yang tidak dikenal sama-sama memberi `404`. Katalog fasilitas hanya berisi fasilitas yang dipakai listing approved. Listing dengan `is_demo=true` harus ditampilkan sebagai data contoh dan hanya boleh dibuat eksplisit pada environment development.

Harga publik memuat harga tipe kamar terendah (`price_amount`) dan tertinggi (`price_max_amount`) per properti beserta periode properti; web menampilkannya sebagai rentang bila berbeda. `price_asc`/`price_desc` mencocokkan harga tipe kamar dengan `price_period` yang dipilih; API tidak menggandakan satu properti bila beberapa tipe kamar cocok. Jumlah tersedia dihitung dari kamar fisik berstatus `available`, dan respons detail mengagregasikannya per tipe tanpa mengekspos label kamar individual. Alamat lengkap dan `contact_phone` tidak muncul pada daftar atau respons anonim; `has_contact` pada detail menandai apakah nomor tersedia. `location` pada detail memuat `lat`, `lng`, dan `is_exact`, atau `null`; anonim hanya menerima lokasi perkiraan.

Seed demo opsional tersedia untuk membantu pengembangan UI. Jalankan dari `apps/api` setelah migration: `KOSTARA_ENV=development uv run python -m app.seed_demo`. Perintah hanya menerima environment development dan host database lokal; seed tidak berjalan otomatis.

## 4. Pemilik
| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| GET | `/owner/facilities` | Pemilik disetujui | Seluruh katalog fasilitas untuk form listing |
| GET | `/owner/properties` | Pemilik disetujui | Listing milik sendiri |
| GET | `/owner/properties/{propertyId}` | Pemilik listing | Membaca listing milik sendiri |
| GET | `/owner/area` | Pemilik disetujui | Nama area dari `lat` dan `lng`; `422` bila tidak ada, `503` bila layanan mati |
| POST | `/owner/properties` | Pemilik disetujui | Membuat listing |
| PATCH | `/owner/properties/{propertyId}` | Pemilik listing | Mengubah listing |
| POST | `/owner/properties/{propertyId}/archive` | Pemilik listing | Mengarsipkan listing; belum ada endpoint untuk mengembalikannya |
| POST | `/owner/properties/{propertyId}/room-types` | Pemilik listing | Membuat tipe kamar dan menetapkan harga; periode mengikuti properti |
| PATCH | `/owner/properties/{propertyId}/room-types/{roomTypeId}` | Pemilik listing | Mengubah tipe kamar |
| DELETE | `/owner/properties/{propertyId}/room-types/{roomTypeId}` | Pemilik listing | Menghapus tipe kamar yang tidak memiliki kamar |
| POST | `/owner/properties/{propertyId}/rooms` | Pemilik listing | Menambah satu kamar fisik pada tipe kamar |
| PATCH | `/owner/properties/{propertyId}/rooms/{roomId}` | Pemilik listing | Mengubah label/status kamar |
| POST | `/owner/properties/{propertyId}/photos` | Pemilik listing | Mengunggah foto |
| DELETE | `/owner/properties/{propertyId}/photos/{photoId}` | Pemilik listing | Menghapus foto |
| POST | `/owner/properties/{propertyId}/submit-review` | Pemilik listing | Mengirim listing untuk verifikasi |

Payload create/update listing menerima `contact_phone` (nomor seluler Indonesia, dinormalisasi menjadi `628…`); nomor wajib ada untuk `submit-review` dan tidak dapat dikosongkan pada listing pending/approved. `latitude` dan `longitude` wajib saat create dan tidak dapat dikosongkan. `area` ditentukan server dari titik itu; nilai `area` dari klien diabaikan.

Payload create/update listing juga menerima `facility_ids`; ID yang tidak dikenal ditolak dengan `422`. Minimal satu fasilitas diperlukan untuk `submit-review`, dan listing pending/approved tidak dapat dikosongkan fasilitasnya.

Bila akun pemilik dinonaktifkan, diganti perannya, atau dihapus saat permintaan berjalan, perubahan listing ditolak dengan `403`.

Server memeriksa bahwa listing, tipe kamar, kamar, dan foto terkait benar-benar dimiliki pengguna. Semua mutasi memakai CSRF + same-origin. Upload dibatasi 10 MB per foto, 10 foto per listing, dan format JPEG/PNG/WebP yang kontennya valid. Object disimpan di bucket privat Backblaze B2; foto draft/pending tetap privat dan foto approved menerima URL baca sementara. Foto legacy yang masih berupa URL eksternal tidak disajikan oleh API baru; owner mengunggah ulang ke B2.

Edit konten/harga/foto/tipe/fasilitas pada listing approved mengubah status menjadi `pending_review` dan menyembunyikan listing dari endpoint publik sampai disetujui ulang. Perubahan status kamar atau pensiun unit tidak memicu review; perubahan tersebut memperbarui `last_availability_update_at`. Status `retired` mengecualikan kamar dari jumlah total dan tersedia.

## 5. Moderasi admin

| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| GET | `/admin/properties` | Admin | Daftar menurut `status`: `pending_review` (default), `approved`, `needs_revision`, atau `rejected`; `page` dan `limit` (default 20, maksimum 50) |
| GET | `/admin/properties/{propertyId}` | Admin | Detail, foto, pemilik (`null` bila akunnya dihapus), riwayat, dan `version`; draft memberi `404` |
| POST | `/admin/properties/{propertyId}/approve` | Admin | Menyetujui listing `pending_review` |
| POST | `/admin/properties/{propertyId}/reject` | Admin | Menolak listing `pending_review` dengan alasan |
| POST | `/admin/properties/{propertyId}/request-revision` | Admin | Meminta revisi listing `pending_review` atau menurunkan listing `approved` dengan alasan |

Payload: `{ "version": 12 }` untuk approve; `{ "version": 12, "reason": "..." }` untuk dua keputusan lain, dengan alasan 1–500 karakter. Semua mutasi memakai CSRF + same-origin.

`409` berarti isi atau status listing berubah sejak detail dibuka; muat ulang lalu putuskan lagi. `422` berarti alasan tidak valid atau listing belum lengkap saat disetujui. Respons sukses memuat detail terbaru. Setiap keputusan mencatat aktor, waktu, status lama/baru, dan alasan.

Respons `/owner/properties` memuat `moderation_history` tanpa nama admin.

## 6. Fitur lanjutan — belum diimplementasikan
### Lokasi
- Pencarian alamat jalan lewat ketikan ditunda; saran nama area sudah tersedia (DEC-018).

### Chat internal (opsional)
- `POST /conversations`
- `GET /conversations`
- `GET /conversations/{conversationId}/messages`
- `POST /conversations/{conversationId}/messages`

Setiap operasi wajib memastikan pengguna adalah anggota percakapan. Perlu pembatasan spam, moderasi, dan kebijakan retensi.

### Ulasan (opsional)
- `GET /properties/{propertyId}/reviews`
- `POST /properties/{propertyId}/reviews`
- `PATCH /reviews/{reviewId}` jika edit diizinkan.
- `POST /reviews/{reviewId}/report` jika pelaporan diimplementasikan.

## 7. Contoh respons daftar

```json
{
  "data": [
    {
      "id": 1,
      "name": "Paviliun Dago Rindang",
      "description": "Kamar terang dengan area bersama yang teduh.",
      "area": "Dago, Coblong",
      "address_text": null,
      "price_amount": 1450000,
      "currency": "IDR",
      "price_period": "month",
      "available_rooms": 2,
      "facilities": [{ "id": 1, "name": "Wi-Fi" }],
      "photo_url": null,
      "photo_alt": null,
      "updated_at": "2026-12-16T14:09:29.893218Z",
      "last_availability_update_at": null,
      "is_demo": true
    }
  ],
  "pagination": { "page": 1, "limit": 12, "total": 1, "pages": 1 }
}
```

## 8. Hal yang perlu diputuskan
- Format error baku, termasuk `request_id` dan bahasa pesan.
- Apakah endpoint perlu prefix versi sebelum pilot.
