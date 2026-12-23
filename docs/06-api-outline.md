# Outline API Awal

Dokumen ini adalah daftar kontrak endpoint untuk diskusi. Ini **bukan** spesifikasi final; nama endpoint, autentikasi, payload, pagination, dan format error perlu diselaraskan dengan framework dan model data.

Base path usulan: `/api/v1`

## 1. Konvensi
- JSON untuk request/response kecuali upload file.
- Gunakan HTTP status yang sesuai: `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`.
- Format error konsisten, misalnya `code`, `message`, `details`, `request_id`.
- Endpoint privat harus memeriksa autentikasi, role, dan ownership.
- Pagination memakai konvensi yang dipilih tim (`page/limit` atau cursor).
- Filter hanya menerima parameter yang didukung; validasi batas harga dan input.

## 2. Akun
| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| POST | `/auth/register` | Publik | Membuat akun seeker atau owner pending; role admin dilarang |
| POST | `/auth/login` | Publik | Membuat sesi cookie server-side |
| POST | `/auth/logout` | Pengguna login | Menghapus sesi aktif dan cookie |
| GET | `/auth/csrf` | Publik/pengguna login | Mengambil token CSRF untuk sesi aktif |
| GET | `/users/me` | Pengguna login | Profil pengguna saat ini |
| PATCH | `/users/me` | Pengguna login | Memperbarui nama; owner rejected harus memakai endpoint pengajuan ulang |
| GET | `/admin/users?role=owner&status=pending_owner` | Admin | Mengembalikan akun owner pending dengan field `id`, `name`, `email`, `status` |
| POST | `/admin/users/{userId}/approve-owner` | Admin | Mengaktifkan akun pemilik pending |
| POST | `/admin/users/{userId}/reject-owner` | Admin | Menolak owner pending; alasan opsional, maksimal 500 karakter |
| POST | `/owner/account/resubmit` | Owner rejected | Secara atomik memperbarui nama/email dan mengirim ulang; perubahan email memerlukan password saat ini |

Sesi menggunakan cookie `HttpOnly`, `SameSite=Lax`, dan `Secure` di luar development; token opaque hanya disimpan dalam bentuk hash dan berakhir setelah 12 jam. Mutasi terautentikasi memerlukan header `X-CSRF-Token` dan Origin same-origin. Login/register diberi rate limit.

Jika menggunakan penyedia identitas eksternal, endpoint register/login lokal mungkin tidak diperlukan.

## 3. Pencarian dan listing publik
| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| GET | `/properties` | Publik | Daftar listing approved; hanya area kasar, tidak pernah alamat lengkap |
| GET | `/properties/{propertyId}` | Publik; alamat lengkap hanya akun `active` login | Detail listing approved; alamat lengkap hanya untuk sesi akun aktif, dengan `Cache-Control: private, no-store` |
| GET | `/facilities` | Publik | Katalog fasilitas filter |

Parameter pencarian usulan:
- `q`: kata kunci.
- `min_price`, `max_price`: rentang harga; listing cocok bila setidaknya satu tipe kamar memiliki harga yang masuk rentang.
- `price_period`: `day`, `week`, atau `month`; satu periode berlaku untuk seluruh tipe kamar properti, dan wajib dengan rentang harga.
- `area`: lokasi/area.
- `facility_ids`: fasilitas yang harus tersedia; parameter berulang menggunakan semantik AND.
- `page`, `limit`: pagination; page mulai dari 1, limit default 12 dan maksimum 24.
- `sort`: `newest` (default), `price_asc`, atau `price_desc`; `price_period` wajib untuk sorting harga agar nominal per hari/minggu/bulan tidak dibandingkan lintas periode. ID menjadi tie-breaker deterministik.

Jangan menerima nama kolom SQL mentah dari parameter `sort`.

Endpoint publik hanya membaca listing berstatus `approved`. Detail listing dengan status lain dan ID yang tidak dikenal sama-sama memberi `404`. Katalog fasilitas hanya berisi fasilitas yang dipakai listing approved. Listing dengan `is_demo=true` harus ditampilkan sebagai data contoh dan hanya boleh dibuat eksplisit pada environment development.

Harga publik daftar menampilkan harga terendah per properti beserta periode properti. `price_asc`/`price_desc` mencocokkan harga tipe kamar dengan `price_period` yang dipilih; API tidak menggandakan satu properti bila beberapa tipe kamar cocok. Jumlah tersedia dihitung dari kamar fisik berstatus `available`, dan respons detail mengagregasikannya per tipe tanpa mengekspos label kamar individual. Alamat lengkap tidak muncul pada daftar atau respons anonim.

Seed demo opsional tersedia untuk membantu pengembangan UI. Jalankan dari `apps/api` setelah migration: `KOSTARA_ENV=development uv run python -m app.seed_demo`. Perintah hanya menerima environment development dan host database lokal; seed tidak berjalan otomatis.

## 4. Pemilik
| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| GET | `/owner/properties` | Pemilik disetujui | Listing milik sendiri |
| GET | `/owner/properties/{propertyId}` | Pemilik disetujui pemilik tersebut | Membaca listing privat milik sendiri; probe ownership SPEC-020 |
| POST | `/owner/properties` | Pemilik disetujui | Membuat listing |
| PATCH | `/owner/properties/{propertyId}` | Pemilik pemilik tersebut | Mengubah listing |
| POST | `/owner/properties/{propertyId}/room-types` | Pemilik listing | Membuat tipe kamar dan menetapkan harga; periode mengikuti properti |
| PATCH | `/owner/properties/{propertyId}/room-types/{roomTypeId}` | Pemilik listing | Mengubah tipe kamar |
| POST | `/owner/properties/{propertyId}/rooms` | Pemilik listing | Menambah satu kamar fisik pada tipe kamar |
| PATCH | `/owner/properties/{propertyId}/rooms/{roomId}` | Pemilik listing | Mengubah label/status kamar |
| POST | `/owner/properties/{propertyId}/photos` | Pemilik pemilik tersebut | Mengunggah foto |
| DELETE | `/owner/properties/{propertyId}/photos/{photoId}` | Pemilik pemilik tersebut | Menghapus foto |
| POST | `/owner/properties/{propertyId}/submit-review` | Pemilik pemilik tersebut | Mengirim listing untuk verifikasi |

Server harus memeriksa bahwa listing, tipe kamar, kamar, dan foto terkait benar-benar dimiliki pengguna. Semua mutasi memakai CSRF + same-origin. Upload dibatasi 10 MB per foto, 10 foto per listing, dan format JPEG/PNG/WebP yang kontennya valid. Object disimpan di bucket privat Backblaze B2; foto draft/pending tetap privat dan foto approved menerima URL baca sementara. Foto legacy yang masih berupa URL eksternal tidak disajikan oleh API baru; owner mengunggah ulang ke B2.

Edit konten/harga/foto/tipe pada listing approved mengubah status menjadi `pending_review` dan menyembunyikan listing dari endpoint publik sampai disetujui ulang. Perubahan status kamar atau pensiun unit tidak memicu review; perubahan tersebut memperbarui `last_availability_update_at`. Status `retired` mengecualikan kamar dari jumlah total dan tersedia.

## 5. Admin dan moderasi
| Method | Endpoint | Akses | Tujuan |
|---|---|---|---|
| GET | `/admin/properties?status=pending_review` | Admin | Antrean moderasi |
| POST | `/admin/properties/{propertyId}/approve` | Admin | Menyetujui listing |
| POST | `/admin/properties/{propertyId}/reject` | Admin | Menolak listing dengan alasan |
| POST | `/admin/properties/{propertyId}/request-revision` | Admin | Meminta perbaikan |

Semua keputusan harus mencatat aktor, waktu, status sebelumnya/baru, dan alasan bila relevan.

## 6. Fitur lanjutan
### Lokasi
- `GET /properties/{propertyId}/location`
- Integrasi peta/geocoding bergantung pada provider yang dipilih dan aturan biaya/privasi.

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

## 7. Contoh respons daftar (ilustratif)
```json
{
  "data": [
    {
      "id": "property-id",
      "name": "Kos Melati",
      "price": {
        "amount": 1200000,
        "currency": "IDR",
        "period": "month"
      },
      "area": "Area contoh",
      "availableRooms": 2,
      "thumbnailUrl": "https://storage.example/photo.jpg"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

## 8. Hal yang perlu diputuskan
- Format error baku.
- Pagination dan sorting.
- Batas request dan upload.
- Apakah API publik boleh diakses tanpa login.
- Apakah kontak pemilik berupa data publik, link eksternal, atau chat internal.
- Apakah endpoint admin menggunakan role internal atau identity provider.
