# Model Data

Diselaraskan dengan migration `0011_property_location` pada 2026-12-27. Sumber skema adalah `apps/api/app/db/models.py`. Entitas yang belum ada di database dikumpulkan pada bagian 1.2. Semua `id` bertipe integer.

## 1. Entitas

### 1.1 Sudah ada di database

### users
Mewakili akun pencari, pemilik, atau admin.
- `id` — primary key.
- `name` — nama tampilan.
- `email` — identitas login unik, dinormalisasi lowercase.
- `password_hash` — hash Argon2id bila autentikasi dikelola aplikasi.
- `role` — `seeker`, `owner`, atau `admin`.
- `status` — `active`, `pending_owner`, `rejected`, `disabled`, atau `locked`.
- `deleted_at` — terisi bila akun dihapus. Nama dan email disamarkan, password diganti nilai acak, status menjadi `disabled`, dan barisnya dipertahankan untuk riwayat.
- `must_change_password` — `true` selama akun masih memakai password sementara dari admin.
- `rejection_reason` — catatan penolakan owner opsional (maks. 500 karakter); dihapus saat owner mengirim ulang, tanpa riwayat penolakan.
- `created_at`, `updated_at`.

### auth_sessions
- `id`, `user_id`, `token_hash` (unik), `csrf_token`, `expires_at`, `created_at`.
- Token sesi mentah hanya berada di cookie; database hanya menyimpan hash token sesi. Token CSRF bukan credential autentikasi dan disimpan bersama row sesi.

### properties
Mewakili listing kos.
- `id`.
- `owner_id` — FK ke `users.id`; nullable hanya untuk data demo/legacy tanpa pemilik.
- `name`, `description`.
- `address_text` — alamat lengkap; hanya diberikan kepada akun aktif yang terautentikasi pada endpoint detail.
- `contact_phone` — satu nomor WhatsApp per listing dalam bentuk `628…`; nullable; aksesnya sama dengan `address_text`.
- `latitude`, `longitude` — titik kos di peta; keduanya terisi atau keduanya kosong. Wajib saat membuat listing; listing lama boleh kosong. Anonim hanya menerima titik yang dibulatkan ke kelipatan 0,005 derajat.
- `area` — lokasi kasar yang aman ditampilkan publik; diisi server dari titik di peta (DEC-017).
- `price_amount` — salinan harga tipe termurah, disinkronkan API saat tipe kamar berubah; bukan sumber harga kanonis.
- `price_period` — satu periode bersama untuk semua tipe kamar: `day`, `week`, atau `month`.
- `currency` — `IDR` untuk kontrak MVP.
- `status` — draft/pending_review/approved/rejected/needs_revision/archived.
- `is_demo` — penanda data contoh.
- `created_at`, `updated_at`, `last_availability_update_at`.

Harga listing publik `price_amount` diturunkan dari tipe kamar dengan harga terendah, dan `price_max_amount` dari yang tertinggi; `price_period` berasal dari properti. Filter harga mencocokkan tipe kamar yang memenuhi rentang dan menggunakan periode bersama properti. `price_amount` pada kontrak API bukan sumber harga kanonis.

### room_types
Mewakili jenis kamar pada satu properti; harga ditetapkan pada level tipe kamar.
- `id`.
- `property_id` — FK ke `properties.id`.
- `name`.
- `price_amount` — non-negatif.
- `created_at`, `updated_at`.

### rooms
Satu row mewakili satu kamar fisik, bukan jumlah agregat.
- `id`.
- `property_id` — FK ke `properties.id`.
- `room_type_id` — FK ke `room_types.id`.
- `label` — unik dalam satu properti.
- `availability_status` — `available`, `occupied`, `maintenance`, `needs_reconciliation` untuk unit hasil migrasi yang belum dikonfirmasi, atau `retired`.
- `created_at`, `updated_at`.

Jumlah ketersediaan pada API publik dihitung dari kamar berstatus `available`; `needs_reconciliation` tidak dianggap tersedia dan `retired` dikecualikan dari jumlah total. Perubahan status/retirement memperbarui `last_availability_update_at` tanpa re-review konten.

Migration yang disetujui: setiap baris kamar agregat lama menjadi satu `room_type`; harga lama properti disalin ke tipe dan periodenya tetap pada properti. Migration membuat `quantity_total` unit dengan label deterministik sementara, mempertahankan `quantity_available` unit berstatus `available`, dan memberi sisa unit status `needs_reconciliation`. Jika property legacy tidak memiliki baris kamar agregat, migration membuat tipe `Legacy` dengan harga lama dan nol unit; inventaris tidak dikarang.

### facilities
Katalog fasilitas, misalnya Wi-Fi, parkir, kamar mandi dalam.
- `id`, `name` (unik).
- Berisi sepuluh fasilitas tetap yang diisi migration `0006_facility_catalog`; pemilik memilih dari daftar ini.

### property_facilities
Relasi many-to-many.
- `property_id`.
- `facility_id`.
- Primary key gabungan dari kedua kolom.

### property_photos
Metadata foto; file sebenarnya disimpan di object storage.
- `id`, `property_id`, `storage_key` (object key Backblaze B2), `alt_text`, `sort_order`, `created_at`.
- `legacy_url` hanya untuk mempertahankan referensi foto lama; tidak dikirim oleh API baru dan menandakan owner perlu mengunggah ulang ke B2.
- Bucket tetap privat; foto listing approved dapat ditampilkan publik melalui akses baca sementara, sedangkan foto draft/pending tidak dapat dibaca publik.
- Batas: 10 MB per foto dan 10 foto per listing; JPEG, PNG, WebP dengan validasi konten.

### audit_events
Perubahan listing oleh pemilik, dan pengarsipan listing saat admin menghapus akun.
- `id`, `actor_id`, `property_id`, `action`, `changed_fields`, `created_at`.
- Tidak menyimpan nilai lama/baru, password, token, atau credential.

### user_events
Tindakan admin terhadap akun; ditampilkan di Riwayat akun.
- `id`, `actor_id` (FK admin), `user_id` (FK akun tujuan), `action` (`created`, `updated`, `role_changed`, `disabled`, `enabled`, `password_reset`, `owner_approved`, `owner_rejected`, `deleted`), `from_role`, `to_role`, `created_at`. Password tidak dicatat.

### moderation_events
- `id`, `property_id`, `actor_id`, `action` (approve/reject/request_revision), `from_status`, `to_status`, `reason`, `created_at`.
- `reason` wajib kecuali untuk approve, maksimal 500 karakter, dan terlihat oleh pemilik listing.
- Aplikasi hanya menambah baris; listing dan admin yang tercatat tidak dapat dihapus dari database.

### Data publik awal SPEC-010

- `properties`: `id`, `name`, `description`, `area`, derived `price_amount`, `currency`, shared `price_period`, `status`, `is_demo`, `last_availability_update_at`, `created_at`, `updated_at`; `address_text` hanya disertakan pada detail untuk akun aktif terautentikasi.
- `room_types` menyimpan nama dan harga per tipe; `rooms` menyimpan unit fisik dan status individual. API publik tetap mengagregasi jumlah unit tersedia per tipe.
- `facilities` dan `property_facilities` adalah katalog many-to-many; hanya fasilitas pada listing approved diekspos melalui API publik.
- Periode harga disimpan per properti; harga tiap tipe kamar berbeda dalam periode yang sama.
- `is_demo` membedakan seed pengembangan dari listing bisnis; demo tidak boleh dibuat otomatis pada production.

### 1.2 Belum ada di database (rancangan)

### listing_reviews (fitur lanjutan)
- `id`, `property_id`, `reviewer_id`.
- `rating`, `review_text`.
- `status` — published/hidden/pending_moderation sesuai kebijakan.
- `created_at`, `updated_at`.

Perlu aturan kelayakan reviewer dan constraint untuk mencegah ulasan duplikat.

### conversations/messages (jika chat internal dipilih)
- `conversations`: `id`, `property_id`, `seeker_id`, `owner_id`, timestamps.
- `messages`: `id`, `conversation_id`, `sender_id`, `body`, `created_at`, `read_at` (opsional).

Chat internal menambah kebutuhan otorisasi, anti-spam, retensi, pelaporan, dan notifikasi. Jika bukan kebutuhan MVP, mulai dari kanal kontak yang disepakati.

## 2. Relasi konseptual

`LISTING_REVIEWS` belum ada di database.

```mermaid
erDiagram
    USERS ||--o{ AUTH_SESSIONS : has
    USERS ||--o{ PROPERTIES : owns
    PROPERTIES ||--o{ ROOMS : contains
    PROPERTIES ||--o{ ROOM_TYPES : offers
    ROOM_TYPES ||--o{ ROOMS : contains
    PROPERTIES ||--o{ PROPERTY_PHOTOS : has
    PROPERTIES ||--o{ PROPERTY_FACILITIES : includes
    FACILITIES ||--o{ PROPERTY_FACILITIES : maps
    USERS ||--o{ LISTING_REVIEWS : writes
    PROPERTIES ||--o{ LISTING_REVIEWS : receives
    PROPERTIES ||--o{ MODERATION_EVENTS : tracks
    USERS ||--o{ MODERATION_EVENTS : performs
    USERS ||--o{ USER_EVENTS : performs
    USERS ||--o{ USER_EVENTS : receives
    USERS ||--o{ AUDIT_EVENTS : triggers
    PROPERTIES ||--o{ AUDIT_EVENTS : records
```

## 3. Constraint dan indeks
- Email unik; dipakai sebagai identitas login.
- Foreign key untuk relasi antar entitas.
- `price_amount >= 0`; jumlah kamar tidak negatif.
- `rooms.label` unik dalam satu properti; status kamar dibatasi pada enum yang disepakati.
- Indeks tersedia pada `properties.status`, `owner_id`, `area`, gabungan `status, updated_at, id`, serta foreign key. Harga dan kata kunci belum diindeks khusus.
- Pencarian teks dapat menggunakan fitur database atau search service setelah kebutuhan diukur.
- Jangan menyimpan koordinat sebagai string jika perlu pencarian spasial.

## 4. Pertanyaan desain data
1. Masa retensi `audit_events`, `moderation_events`, dan `user_events` belum ditetapkan; saat ini tidak ada penghapusan otomatis.
2. [Diputuskan melalui DEC-006] Foto disimpan di bucket privat Backblaze B2; foto listing approved memakai URL baca sementara.
3. Fasilitas memakai katalog global (`facilities`). Isinya tetap dan diubah melalui migration (DEC-011).
4. Implementasi saat ini: satu akun memiliki satu role.
5. Bagaimana bukti bahwa reviewer pernah tinggal?
6. [Diputuskan DEC-005/006] Edit konten, harga, foto, atau tipe memerlukan review ulang; perubahan inventaris kamar tidak.

## 5. Migrasi dan integritas
- Gunakan migration yang tersimpan di version control.
- Jangan mengubah skema produksi secara manual tanpa migration.
- Uji migration pada database kosong dan database yang memiliki data uji.
- Untuk perubahan berisiko, siapkan prosedur backup/rollback.
