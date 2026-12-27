# UML dan Diagram Alur — Aplikasi Kostara

Dokumen ini melengkapi PRD, product backlog, arsitektur, dan model data Kostara dengan use case, class, sequence, activity, dan state diagram untuk MVP. Beberapa sequence dan activity diagram dipisahkan berdasarkan alur actor agar tanggung jawab dan prosesnya lebih mudah dibaca. Diagram menggunakan Mermaid agar dapat dirender langsung oleh platform yang mendukung Markdown Mermaid.

> **Kondisi 2026-12-27:** semua alur pada dokumen ini sudah diimplementasikan, termasuk kontak lewat WhatsApp, pengelolaan akun, dan lokasi di peta.

## 1. Use Case Diagram

```mermaid
flowchart LR
    Seeker["Pencari Kos"]
    Owner["Pemilik Kos"]
    Admin["Admin"]

    subgraph Kostara["Sistem Kostara"]
        UC1((Registrasi))
        UC2((Login))
        UC3((Melihat daftar kos))
        UC4((Mencari dan memfilter kos))
        UC5((Melihat detail kos))
        UC6((Menghubungi pemilik))
        UC7((Mengelola listing))
        UC8((Mengunggah foto))
        UC9((Mengelola kamar dan ketersediaan))
        UC10((Mengirim listing untuk verifikasi))
        UC11((Melihat antrean verifikasi))
        UC12((Menyetujui listing))
        UC13((Menolak atau meminta revisi))
        UC14((Menyetujui atau menolak akun pemilik))
        UC15((Mengubah akun sendiri))
        UC16((Mengelola akun pengguna))
        UC17((Menghapus akun))
        UC18((Melihat riwayat akun))
    end

    Seeker --> UC1
    Seeker --> UC2
    Seeker --> UC3
    Seeker --> UC4
    Seeker --> UC5
    Seeker --> UC6
    Seeker --> UC15

    Owner --> UC1
    Owner --> UC2
    Owner --> UC7
    Owner --> UC8
    Owner --> UC9
    Owner --> UC10
    Owner --> UC15

    Admin --> UC2
    Admin --> UC11
    Admin --> UC12
    Admin --> UC13
    Admin --> UC14
    Admin --> UC15
    Admin --> UC16
    Admin --> UC17
    Admin --> UC18

    UC4 -. menggunakan hasil .-> UC3
    UC5 -. dibuka dari .-> UC3
    UC10 -. mengubah status menjadi pending_review .-> UC11
    UC12 -. membuat listing tampil publik .-> UC3
    UC13 -. mengembalikan listing untuk perbaikan .-> UC7
```

### Penjelasan

- **Pencari kos** dapat melakukan registrasi atau login, melihat listing yang sudah disetujui, menggunakan pencarian dan filter, membuka detail kos, serta menghubungi pemilik lewat WhatsApp setelah masuk.
- **Pemilik kos** dapat melakukan registrasi atau login, membuat dan memperbarui listing, mengunggah foto, mengelola kamar, memperbarui ketersediaan, dan mengirim listing untuk diverifikasi.
- **Admin** menyetujui atau menolak akun pemilik yang mendaftar (UC14, sudah tersedia di `/admin`). Akun admin pertama dibuat lewat perintah di server, dan berikutnya oleh admin lain dari Kelola user; registrasi publik tidak menyediakan role admin. Setelah login, admin melihat antrean listing berstatus `pending_review`, kemudian menyetujui, menolak, atau meminta revisi.
- **Pengelolaan akun:** semua role mengubah nama, email, dan password sendiri di `/akun` (UC15). Admin membuat, mengubah, menonaktifkan, mereset, dan menghapus akun lain di `/admin/users` (UC16–17) serta membaca riwayatnya di `/admin/riwayat` (UC18).
- Relasi putus-putus menunjukkan ketergantungan alur, bukan hak akses baru. Contohnya, pencarian bekerja terhadap daftar kos dan detail biasanya dibuka dari hasil daftar.
- Use case ini sengaja membatasi fitur pada MVP. Chat internal, ulasan, dan rating dapat ditambahkan sebagai use case lanjutan setelah keputusan produk ditetapkan.

## 2. Class Diagram

```mermaid
classDiagram
    class User {
        +int id
        +string name
        +string email
        +string passwordHash
        +Role role
        +UserStatus status
        +string rejectionReason
        +bool mustChangePassword
        +datetime deletedAt
        +register()
        +login()
    }

    class Property {
        +int id
        +int ownerId
        +string name
        +string description
        +string area
        +string addressText
        +string contactPhone
        +float latitude
        +float longitude
        +int priceAmount
        +string pricePeriod
        +PropertyStatus status
        +datetime lastAvailabilityUpdateAt
        +create()
        +update()
        +submitForReview()
    }

    class RoomType {
        +int id
        +int propertyId
        +string name
        +int priceAmount
    }

    class Room {
        +int id
        +int propertyId
        +int roomTypeId
        +string label
        +AvailabilityStatus availabilityStatus
        +updateAvailability()
    }

    class AuditEvent {
        +int id
        +int actorId
        +int propertyId
        +string action
        +string[] changedFields
        +datetime createdAt
    }

    class AuthSession {
        +int id
        +int userId
        +string tokenHash
        +string csrfToken
        +datetime expiresAt
    }

    class Facility {
        +int id
        +string name
    }

    class PropertyPhoto {
        +int id
        +int propertyId
        +string storageKey
        +string altText
        +int sortOrder
        +upload()
        +delete()
    }

    class ModerationEvent {
        +int id
        +int propertyId
        +int actorId
        +ModerationAction action
        +PropertyStatus fromStatus
        +PropertyStatus toStatus
        +string reason
        +datetime createdAt
        +record()
    }

    class UserEvent {
        +int id
        +int actorId
        +int userId
        +string action
        +Role fromRole
        +Role toRole
        +datetime createdAt
    }

    User "1" --> "0..*" AuthSession : has
    User "0..1" --> "0..*" Property : owns
    User "0..1" --> "0..*" AuditEvent : performs
    Property "1" *-- "0..*" RoomType : offers
    RoomType "1" --> "0..*" Room : contains
    Property "1" --> "0..*" AuditEvent : records
    Property "1" *-- "0..*" PropertyPhoto : has
    Property "*" -- "*" Facility : provides
    Property "1" --> "0..*" ModerationEvent : has history
    User "1" --> "0..*" ModerationEvent : performs as admin
    User "1" --> "0..*" UserEvent : performs as admin
    User "1" --> "0..*" UserEvent : has history
```

### Penjelasan

- **User** menyimpan identitas dan role. Satu pemilik dapat memiliki banyak listing, dan hanya data contoh yang tidak memiliki pemilik; kepemilikan tetap diperiksa di server.
- **Property** adalah entitas listing kos. `status` mengendalikan visibilitas, misalnya `draft`, `pending_review`, `approved`, `rejected`, `needs_revision`, atau `archived`.
- **RoomType** menyimpan nama dan harga; **Room** mewakili satu kamar fisik beserta statusnya (DEC-005). Jumlah tersedia dihitung dari kamar berstatus `available`.
- **Facility** berelasi many-to-many dengan `Property`; implementasi fisiknya menggunakan tabel penghubung `property_facilities` seperti pada model data.
- **PropertyPhoto** menyimpan metadata dan referensi object storage. File foto tidak disimpan sebagai data arbitrer di web root.
- **AuthSession** adalah sesi login 12 jam; hanya hash tokennya yang disimpan.
- **AuditEvent** mencatat perubahan listing: aktor, aksi, dan nama field.
- **UserEvent** mencatat tindakan admin terhadap akun. Akun yang dihapus disamarkan (`deletedAt` terisi), bukan dibuang, agar riwayat tetap utuh.
- **ModerationEvent** menjadi audit trail keputusan admin, termasuk aktor, waktu, tindakan, dan alasan.
- Garis tebal `*--` menunjukkan komposisi konseptual: kamar dan foto berada dalam konteks listing. Relasinya memakai foreign key di database.
- Diagram ini menggambarkan domain, bukan kelas framework. Skema sebenarnya ada pada `05-data-model.md`.

## 3. Sequence Diagram — Registrasi dan Login

```mermaid
sequenceDiagram
    actor Pengguna
    participant UI as Web Frontend
    participant API as Backend API
    participant DB as Database

    Pengguna->>UI: Membuka halaman masuk atau daftar
    Pengguna->>UI: Mengisi nama, email, kata sandi, dan peran
    UI->>API: POST /api/auth/register
    API->>API: Validasi format dan field wajib
    API->>DB: Periksa email yang sudah terdaftar
    DB-->>API: Hasil pemeriksaan

    alt Email sudah terdaftar
        API-->>UI: 409 Conflict + pesan validasi
        UI-->>Pengguna: Tampilkan email sudah digunakan
    else Data valid dan email unik
        API->>API: Hash kata sandi
        API->>DB: Simpan akun dan peran
        DB-->>API: Akun tersimpan
        API-->>UI: 201 Created
        UI-->>Pengguna: Tampilkan konfirmasi dan form login
    end

    Pengguna->>UI: Mengisi email dan kata sandi
    UI->>API: POST /api/auth/login
    API->>API: Periksa batas 5 percobaan per menit untuk email ini
    API->>DB: Ambil akun berdasarkan email
    DB-->>API: Data akun atau tidak ditemukan
    API->>API: Verifikasi kata sandi dan status akun

    alt Terlalu banyak percobaan
        API-->>UI: 429 Too Many Requests
        UI-->>Pengguna: Minta mencoba lagi nanti
    else Kredensial valid dan akun dapat masuk
        API-->>UI: 200 OK + cookie sesi dan token CSRF
        alt Password masih sementara
            UI-->>Pengguna: Wajib membuat password baru
        else Password sudah milik sendiri
            UI-->>Pengguna: Arahkan sesuai peran
        end
    else Email atau password salah, atau akun nonaktif
        API-->>UI: 401 Unauthorized
        UI-->>Pengguna: Tampilkan pesan login gagal
    end
```

### Penjelasan

- Registrasi memeriksa field wajib, format email, dan keunikan identitas sebelum akun dibuat.
- Kata sandi di-hash sebelum disimpan. Nilai kata sandi asli tidak disimpan di database atau log.
- Pesan login gagal dibuat umum agar tidak mengungkap apakah email tertentu terdaftar atau dinonaktifkan. Pendaftaran juga dibatasi, yaitu 10 kali per menit per alamat IP.
- Akun `pending_owner` dan `rejected` tetap dapat masuk untuk melihat statusnya (bagian 12).
- Setelah login, backend membuat sesi dan mengirim cookie `HttpOnly` (DEC-004). Frontend mengarahkan pencari ke `/`, pemilik ke `/owner`, dan admin ke `/admin`. Akun pemilik baru berstatus `pending_owner` sampai disetujui admin.

## 4. Sequence Diagram — Pencarian dan Detail Kos

```mermaid
sequenceDiagram
    actor Pencari as Pencari Kos
    participant UI as Web Frontend
    participant API as Backend API
    participant DB as Database

    Pencari->>UI: Membuka halaman daftar kos
    UI->>API: GET /api/properties
    API->>DB: Ambil property approved dengan pemilik aktif
    DB-->>API: Daftar listing terverifikasi
    API-->>UI: 200 OK + pagination
    UI-->>Pencari: Tampilkan kartu kos

    opt Mengetik nama area
        UI->>API: GET /api/areas?q=
        API-->>UI: Saran area dari Photon beserta titiknya
        Pencari->>UI: Memilih saran
        UI-->>Pencari: Tandai titik di peta
    end

    Pencari->>UI: Mengisi kata kunci, area, harga, fasilitas, atau titik di peta
    UI->>API: GET /api/properties?q=&area=&min_price=&max_price=&lat=&lng=&radius_km=
    API->>API: Validasi parameter yang diizinkan
    API->>DB: Jalankan query terparameterisasi
    DB-->>API: Hasil yang cocok
    API-->>UI: 200 OK + hasil filter
    UI-->>Pencari: Tampilkan hasil atau empty state

    Pencari->>UI: Memilih satu kartu kos
    UI->>API: GET /api/properties/{propertyId}
    API->>DB: Ambil detail property dan relasi publik
    DB-->>API: Detail listing
    API->>API: Pastikan listing approved dan pemiliknya aktif

    alt Listing masih publik
        API-->>UI: 200 OK + detail, foto, kamar, fasilitas
        UI-->>Pencari: Tampilkan dialog detail
        alt Sudah masuk dengan akun aktif
            UI-->>Pencari: Tampilkan titik persis, nomor, dan tombol WhatsApp
        else Belum masuk
            UI-->>Pencari: Tampilkan lokasi perkiraan dan minta masuk, lalu kembali ke detail yang sama
        end
    else Listing tidak tersedia
        API-->>UI: 404 Not Found
        UI-->>Pencari: Tampilkan listing tidak tersedia
    end
```

### Penjelasan

- Endpoint publik hanya mengembalikan listing berstatus `approved` yang pemiliknya aktif, atau data contoh.
- Semua filter divalidasi dan diproses sebagai parameter aman; frontend tidak mengirim nama kolom SQL mentah.
- Pemeriksaan status dilakukan lagi saat detail dibuka untuk menangani listing yang berubah status setelah daftar dimuat.
- Nomor WhatsApp, alamat lengkap, dan titik persis hanya dikirim kepada akun aktif yang sudah masuk (DEC-005, DEC-013, DEC-016). Jarak selalu dihitung dari lokasi perkiraan.

## 5. Sequence Diagram — Pengajuan dan Verifikasi Listing

```mermaid
sequenceDiagram
    actor Owner as Pemilik Kos
    participant UI as Web Frontend
    participant API as Backend API
    participant DB as Database
    participant Storage as Object Storage
    participant Geo as Nominatim
    actor Admin as Admin

    Owner->>UI: Pasang pin di peta
    UI->>API: GET /api/owner/area?lat=&lng=
    API->>Geo: Minta nama area
    alt Nama area ditemukan
        Geo-->>API: Kelurahan, kecamatan, kota
        API-->>UI: 200 OK + area
    else Layanan mati atau titik tanpa nama
        API-->>UI: 503 atau 422
        UI-->>Owner: Minta coba lagi atau pindahkan pin
    end

    Owner->>UI: Isi data listing dan kamar
    UI->>API: POST /api/owner/properties
    API->>API: Autentikasi, validasi, cek role owner, tentukan area dari pin
    API->>DB: Simpan property berstatus draft
    DB-->>API: Property tersimpan
    API-->>UI: 201 Created + property

    Owner->>UI: Unggah foto
    UI->>API: POST /api/owner/properties/{id}/photos
    API->>API: Cek ownership dan validasi file
    API->>Storage: Simpan file foto
    Storage-->>API: Berhasil
    API->>DB: Simpan metadata foto
    DB-->>API: Metadata tersimpan
    API-->>UI: 201 Created + photo metadata

    Owner->>UI: Kirim listing untuk verifikasi
    UI->>API: POST /api/owner/properties/{id}/submit-review
    API->>API: Cek field wajib dan ownership
    API->>DB: Ubah status menjadi pending_review
    DB-->>API: Status tersimpan
    API-->>UI: 200 OK + pending_review

    Admin->>UI: Buka antrean verifikasi
    UI->>API: GET /api/admin/properties?status=pending_review
    API->>API: Autentikasi dan cek role admin
    API->>DB: Ambil listing pending_review
    DB-->>API: Daftar listing
    API-->>UI: 200 OK + daftar listing

    Admin->>UI: Setujui listing
    UI->>API: POST /api/admin/properties/{id}/approve
    API->>API: Cek role admin, status, version, dan kelengkapan listing
    API->>DB: Ubah status menjadi approved
    API->>DB: Simpan moderation_event
    DB-->>API: Transaksi berhasil
    API-->>UI: 200 OK + approved
```

### Penjelasan

1. Pemilik mengirim data listing. Backend memvalidasi autentikasi, role, field wajib, dan kepemilikan sebelum menyimpan data.
2. Foto divalidasi berdasarkan ukuran, MIME type, ekstensi, dan konten. File disimpan di object storage, sedangkan database menyimpan metadata dan referensinya.
3. Listing belum langsung terlihat publik. Pemilik harus mengirimnya untuk verifikasi sehingga status berubah dari `draft` menjadi `pending_review`.
4. Admin mengambil antrean khusus melalui endpoint privat. Pemeriksaan role dilakukan di server, bukan hanya dengan menyembunyikan tombol di frontend.
5. Saat disetujui, backend mengubah status listing dan membuat catatan `moderation_event` dalam transaksi yang sama. Hanya status `approved` yang boleh muncul pada endpoint publik.
6. Untuk keputusan `reject` atau `request-revision`, langkah terakhir menggunakan status yang sesuai dan mewajibkan alasan. Jika salah satu validasi gagal, request dihentikan dan perubahan tidak disimpan.

## 6. Sequence Diagram — Admin Melakukan Verifikasi

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin Dashboard
    participant API as Backend API
    participant DB as Database

    Admin->>UI: Login ke dashboard
    UI->>API: POST /api/auth/login
    API-->>UI: Sesi admin, arahkan ke /admin

    Admin->>UI: Membuka antrean verifikasi
    UI->>API: GET /api/admin/properties?status=pending_review
    API->>DB: Ambil listing pending_review
    DB-->>API: Daftar listing
    API-->>UI: Daftar listing

    Admin->>UI: Memilih listing
    UI->>API: GET /api/admin/properties/{id}
    API->>DB: Ambil detail listing
    DB-->>API: Detail properti
    API-->>UI: Detail listing

    Admin->>UI: Memilih keputusan
    Note over UI,API: Keputusan menyertakan version. Bila listing sudah berubah, API menjawab 409.
    alt Listing disetujui
        UI->>API: POST /api/admin/properties/{id}/approve
        API->>DB: Update status approved
        API->>DB: Simpan moderation_event
        DB-->>API: Berhasil
        API-->>UI: Listing disetujui
    else Listing ditolak
        UI->>API: POST /api/admin/properties/{id}/reject
        API->>DB: Update status rejected
        API->>DB: Simpan moderation_event beserta alasan
        DB-->>API: Berhasil
        API-->>UI: Listing ditolak
    else Meminta revisi, atau menurunkan listing yang sudah tayang
        UI->>API: POST /api/admin/properties/{id}/request-revision
        API->>DB: Update status needs_revision
        API->>DB: Simpan moderation_event beserta alasan
        DB-->>API: Berhasil
        API-->>UI: Revisi diperlukan
    end
```

### Penjelasan

- Diagram ini berfokus pada pekerjaan admin setelah akun internal admin digunakan untuk login. Registrasi admin tidak dilakukan melalui form publik.
- Admin membuka antrean listing yang berstatus `pending_review`, lalu memilih satu listing untuk melihat detail sebelum mengambil keputusan.
- Admin dapat menyetujui listing, menolaknya, atau meminta pemilik melakukan revisi. Setiap keputusan mengubah status listing ke `approved`, `rejected`, atau `needs_revision`.
- Listing `approved` dibuka dari filter status yang sama. Admin menurunkannya dengan meminta revisi; listing langsung hilang dari publik.
- Penolakan dan permintaan revisi harus disertai alasan agar pemilik mengetahui tindakan yang perlu dilakukan.
- Backend menyimpan keputusan ke `moderation_event` sebagai audit trail, termasuk admin yang bertindak, waktu, aksi, dan alasan. Listing yang disetujui baru dapat tampil pada halaman publik.
- Sequence ini memperinci langkah moderasi admin, sedangkan sequence pengajuan dan verifikasi sebelumnya menunjukkan alur ujung-ke-ujung dari sisi pemilik hingga admin.

## 7. Activity Diagram — Pencarian Kos hingga Membuka Detail

```mermaid
flowchart TD
    Start((Mulai)) --> Open[Pengunjung membuka halaman daftar kos]
    Open --> Load[Frontend meminta daftar listing approved]
    Load --> Check{Request berhasil?}

    Check -- Tidak --> Error[Tampilkan pesan error dan opsi coba lagi]
    Error --> Retry{Coba lagi?}
    Retry -- Ya --> Load
    Retry -- Tidak --> End((Selesai))

    Check -- Ya --> HasData{Ada listing?}
    HasData -- Tidak --> Empty[Tampilkan empty state]
    Empty --> End

    HasData -- Ya --> Show[Tampilkan kartu listing dan filter]
    Show --> Input[Pengunjung memasukkan kata kunci/filter]
    Input --> Validate{Parameter valid?}

    Validate -- Tidak --> Invalid[Tampilkan validasi input]
    Invalid --> Input

    Validate -- Ya --> Search[Frontend meminta hasil pencarian/filter]
    Search --> Result{Ada hasil?}
    Result -- Tidak --> NoResult[Tampilkan tidak ada hasil]
    NoResult --> Clear{Hapus filter?}
    Clear -- Ya --> Show
    Clear -- Tidak --> End

    Result -- Ya --> Filtered[Tampilkan hasil yang sesuai]
    Filtered --> Select[Pengunjung memilih listing]
    Select --> Detail[Frontend meminta detail property]
    Detail --> Public{Status listing approved?}
    Public -- Tidak --> NotFound[Tampilkan listing tidak tersedia]
    NotFound --> End
    Public -- Ya --> DetailPage[Tampilkan detail, foto, fasilitas, harga, lokasi, kamar]
    DetailPage --> Contact{Ingin menghubungi pemilik?}
    Contact -- Ya --> LoggedIn{Sudah masuk?}
    LoggedIn -- Tidak --> SignIn[Masuk atau daftar]
    SignIn --> Channel
    LoggedIn -- Ya --> Channel[Tampilkan nomor dan tombol WhatsApp]
    Channel --> End
    Contact -- Tidak --> End
```

### Penjelasan

- Proses dimulai tanpa mewajibkan login, karena daftar publik dapat diakses tanpa akun. Alamat lengkap hanya tampil untuk akun aktif yang login.
- Sistem hanya meminta dan menampilkan listing berstatus `approved`. Filter dan pencarian diproses backend menggunakan parameter yang diizinkan, bukan query SQL mentah dari input pengguna.
- Ada jalur khusus untuk error request, daftar kosong, hasil pencarian kosong, dan parameter tidak valid. Keempat kondisi ini penting agar pengguna tidak melihat halaman kosong tanpa informasi.
- Setelah pengguna memilih listing, backend tetap memeriksa status publik. Pemeriksaan kedua mencegah listing yang berubah status atau tidak berwenang tetap tampil melalui URL langsung.
- Detail kos memuat informasi utama: nama, deskripsi, harga, fasilitas, foto, lokasi, ketersediaan, dan waktu pembaruan jika tersedia.
- Kanal kontak adalah WhatsApp dan hanya terlihat setelah masuk (DEC-013).

## 8. Activity Diagram — Pemilik Mengelola Listing

```mermaid
flowchart TD
    Start((Mulai)) --> Login[Pemilik login]
    Login --> Auth{Autentikasi berhasil?}
    Auth -- Tidak --> LoginError[Tampilkan pesan login gagal]
    LoginError --> End((Selesai))
    Auth -- Ya --> Active{Akun sudah aktif?}
    Active -- Tidak --> Status[Tampilkan status persetujuan akun]
    Status --> End
    Active -- Ya --> Dashboard[Buka dashboard pemilik]
    Dashboard --> Choice{Pilih aktivitas}
    Choice -- Selesai --> End

    Choice -- Buat listing --> Create[Pasang pin dan isi info kos]
    Create --> CreateValid{Isian valid?}
    CreateValid -- Tidak --> CreateError[Tampilkan error, isian tetap ada]
    CreateError --> Create
    CreateValid -- Ya --> Draft[Simpan sebagai draft]
    Draft --> Manage

    Choice -- Kelola listing --> Ownership{Listing milik pengguna?}
    Ownership -- Tidak --> Denied[Jawab 404 tanpa membuka data]
    Denied --> Dashboard
    Ownership -- Ya --> Manage{Pilih bagian}

    Manage -- Info kos, tipe kamar, atau foto --> Content[Ubah isi listing]
    Content --> ContentValid{Isian atau file valid?}
    ContentValid -- Tidak --> ContentError[Tampilkan error]
    ContentError --> Content
    ContentValid -- Ya --> Live{Listing sedang tayang?}
    Live -- Ya --> Rereview[Simpan, sembunyikan dari publik, tinjau ulang]
    Live -- Tidak --> Keep[Simpan, status tetap]
    Rereview --> Manage
    Keep --> Manage

    Manage -- Kamar --> Room[Tambah kamar atau ubah label dan status]
    Room --> RoomValid{Label dan status valid?}
    RoomValid -- Tidak --> RoomError[Tampilkan error]
    RoomError --> Room
    RoomValid -- Ya --> SaveRoom[Simpan ketersediaan, status listing tetap]
    SaveRoom --> Manage

    Manage -- Kirim untuk ditinjau --> Ready{Semua syarat lengkap?}
    Ready -- Tidak --> Missing[Tunjukkan syarat yang belum lengkap]
    Missing --> Manage
    Ready -- Ya --> Review[Ubah status menjadi pending_review]
    Review --> Dashboard

    Manage -- Arsipkan --> Confirm{Konfirmasi?}
    Confirm -- Tidak --> Manage
    Confirm -- Ya --> Archive[Ubah status menjadi archived]
    Archive --> Dashboard
    Manage -- Kembali --> Dashboard
```

### Penjelasan

- Pemilik harus login dan hanya boleh mengelola listing yang dimilikinya.
- Listing dapat disimpan sebagai draft sebelum diajukan untuk verifikasi.
- Field wajib, harga, jumlah kamar, dan file foto divalidasi sebelum disimpan. Area tidak diketik; server mengisinya dari pin (DEC-017).
- Pengajuan verifikasi mengubah status listing menjadi `pending_review`. Listing belum tampil publik sampai disetujui admin.
- Sebelum dikirim, listing wajib memiliki nama, deskripsi, area, tipe kamar dengan harga, minimal satu kamar, minimal satu fasilitas, nomor WhatsApp, dan titik di peta. Foto dan alamat lengkap opsional.
- Edit konten, harga, fasilitas, foto, atau tipe kamar pada listing approved mengembalikannya ke `pending_review`; perubahan kamar tidak (DEC-005/006).
- Listing yang diarsipkan belum dapat dikembalikan. Semua perubahan status ada di bagian 11.

## 9. Activity Diagram — Admin Memoderasi Listing

```mermaid
flowchart TD
    Start((Mulai)) --> Login[Admin login]
    Login --> Auth{Role admin valid?}
    Auth -- Tidak --> Denied[Tolak akses panel admin]
    Denied --> End((Selesai))
    Auth -- Ya --> Queue[Buka Tinjau listing]
    Queue --> More{Ada yang akan diperiksa?}
    More -- Tidak --> End
    More -- Ya --> Filter[Pilih filter status dan buka listing]
    Filter --> Status{Status listing?}

    Status -- pending_review --> Check[Periksa data wajib, foto, fasilitas, kamar, nomor WhatsApp, dan titik di peta]
    Check --> Decision{Keputusan?}
    Decision -- Setujui --> Approve[Kirim persetujuan]
    Decision -- Minta revisi --> Reason[Isi alasan]
    Decision -- Tolak --> Reason

    Status -- approved --> Problem{Listing bermasalah?}
    Problem -- Tidak --> Queue
    Problem -- Ya, turunkan --> Reason
    Status -- needs_revision atau rejected --> Read[Baca riwayat keputusan]
    Read --> Queue

    Approve --> Fresh{Listing berubah sejak dibuka?}
    Reason --> Fresh
    Fresh -- Ya --> Conflict[Tolak dengan 409 dan muat ulang]
    Conflict --> Filter
    Fresh -- Tidak --> Complete{Syarat keputusan terpenuhi?}
    Complete -- Tidak --> Invalid[Tolak dengan 422 dan tampilkan error]
    Invalid --> Filter
    Complete -- Ya --> Save[Ubah status dan simpan riwayat: aktor, waktu, status, alasan]
    Save --> Queue
```

### Penjelasan

- Hanya akun dengan role admin yang dapat mengakses antrean dan mengambil keputusan.
- Admin memeriksa informasi listing, foto, fasilitas, harga, dan data kamar berdasarkan checklist yang disepakati.
- Listing lengkap dapat disetujui dan menjadi publik. Kelengkapan diperiksa lagi oleh server; revisi dan penolakan wajib beralasan.
- Listing yang sudah tayang dapat diturunkan menjadi `needs_revision`, tetapi tidak dapat langsung ditolak.
- Listing yang masih dapat diperbaiki diberi status `needs_revision`, sedangkan pelanggaran atau data yang tidak layak dapat diberi status `rejected`.
- Setiap keputusan menyimpan aktor, waktu, status lama, status baru, dan alasan bila ada.

## 10. Sequence Diagram — Admin Menghapus Akun

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Kelola user
    participant API as Backend API
    participant DB as Database

    Admin->>UI: Memilih Hapus akun
    UI-->>Admin: Tampilkan dampak dan minta konfirmasi
    Admin->>UI: Mengonfirmasi
    UI->>API: DELETE /api/admin/accounts/{id}
    API->>API: Cek role admin dan CSRF

    alt Akun sendiri
        API-->>UI: 409 Conflict
    else Akun tidak ada atau sudah dihapus
        API-->>UI: 404 Not Found
    else Dapat dihapus
        API->>DB: Kunci akun dan listing
        API->>DB: Samarkan nama, email, dan password
        API->>DB: Arsipkan listing dan hapus nomor WhatsApp
        API->>DB: Akhiri semua sesi dan simpan user_event
        DB-->>API: Transaksi berhasil
        API-->>UI: 204 No Content
        UI-->>Admin: Akun hilang dari daftar
    end
```

### Penjelasan

- Semua perubahan terjadi dalam satu transaksi dan tidak dapat dibatalkan. Untuk pemblokiran sementara, admin menonaktifkan akun.
- Perubahan listing yang sedang berjalan ditolak dengan `403`, sehingga tidak ada listing yang tertinggal aktif.
- Riwayat akun menampilkan akun tersebut sebagai "Akun dihapus".

## 11. State Diagram — Status Listing

```mermaid
stateDiagram-v2
    state "Belum diarsipkan" as current {
        [*] --> draft: Pemilik membuat listing
        draft --> pending_review: Pemilik mengirim
        pending_review --> approved: Admin menyetujui
        approved --> pending_review: Pemilik mengubah isi
        pending_review --> rejected: Admin menolak
        rejected --> pending_review: Pemilik mengirim ulang
        approved --> needs_revision: Admin menurunkan
        pending_review --> needs_revision: Admin meminta revisi
        needs_revision --> pending_review: Pemilik mengirim ulang
    }
    [*] --> current
    current --> archived: Pemilik mengarsipkan, atau admin menghapus akunnya
    archived --> [*]
```

### Penjelasan

- Hanya `approved` yang tampil di publik, dan hanya selama akun pemiliknya aktif. Menonaktifkan pemilik menyembunyikan listing tanpa mengubah statusnya.
- Pengarsipan dapat dilakukan dari semua status lain. Pelakunya pemilik, atau otomatis saat admin menghapus akunnya. Belum ada cara mengembalikan listing arsip.
- "Mengubah isi" mencakup info kos, harga, fasilitas, foto, tipe kamar, nomor WhatsApp, dan titik di peta. Perubahan kamar tidak mengubah status.

## 12. State Diagram — Status Akun

```mermaid
stateDiagram-v2
    state "Akun dihapus" as deleted
    state "Akun tersedia" as current {
        state asal <<choice>>
        [*] --> asal
        asal --> pending_owner: Pemilik mendaftar
        asal --> active: Pencari mendaftar, atau admin membuat akun
        pending_owner --> active: Admin menyetujui atau mengganti peran
        pending_owner --> rejected: Admin menolak
        rejected --> pending_owner: Pemilik mengirim ulang
        rejected --> active: Admin mengganti peran
        active --> disabled: Admin menonaktifkan
        disabled --> active: Admin mengaktifkan lagi
    }
    [*] --> current
    current --> deleted: Admin menghapus
    deleted --> [*]
```

### Penjelasan

- Akun `pending_owner` dan `rejected` dapat masuk, tetapi hanya melihat statusnya. Pengajuan ulang harus mengubah nama atau email; perubahan email meminta password saat ini.
- Akun `disabled` tidak dapat masuk dan semua sesinya berakhir.
- Akun dapat dihapus dari semua status. Akun yang dihapus disimpan sebagai `disabled` dengan `deleted_at` terisi, dan tidak dapat diaktifkan lagi (bagian 10).
- Status `locked` tersedia di database dan ditolak saat login, tetapi belum ada fitur yang memakainya.
- Admin tidak dapat melakukan tindakan Kelola user terhadap akunnya sendiri, sehingga selalu ada minimal satu admin aktif.

## 13. Sequence Diagram — Kelola User dan Password Sementara

```mermaid
sequenceDiagram
    actor Admin
    actor Pengguna
    participant UI as Web Frontend
    participant API as Backend API
    participant DB as Database

    alt Membuat akun
        Admin->>UI: Mengisi nama, email, dan peran
        UI->>API: POST /api/admin/accounts
        API->>DB: Simpan akun aktif dengan password sementara dan user_event
    else Mereset password
        Admin->>UI: Memilih Reset password
        UI->>API: POST /api/admin/accounts/{id}/reset-password
        API->>DB: Ganti password, akhiri semua sesi, simpan user_event
    end
    API-->>UI: Password sementara, dikirim satu kali
    UI-->>Admin: Tampilkan password untuk dicatat
    Admin-->>Pengguna: Sampaikan di luar aplikasi

    Pengguna->>UI: Masuk dengan password sementara
    UI->>API: POST /api/auth/login
    API-->>UI: 200 OK, must_change_password aktif
    UI-->>Pengguna: Tampilkan form password baru
    Pengguna->>UI: Mengisi password sementara dan password baru
    UI->>API: POST /api/users/me/password
    API->>DB: Simpan hash baru dan akhiri sesi lain
    API-->>UI: 204 No Content
    UI-->>Pengguna: Buka halaman sesuai peran

    opt Mengubah data, peran, atau status
        Admin->>UI: Menyimpan perubahan
        UI->>API: PATCH /api/admin/accounts/{id}
        alt Akun sendiri, email terpakai, atau perubahan status tidak diizinkan
            API-->>UI: 409 Conflict
        else Valid
            API->>DB: Simpan perubahan dan user_event
            API-->>UI: 200 OK
        end
    end
```

### Penjelasan

- Selama password masih sementara, API menolak endpoint lain yang memerlukan login dengan `403`.
- Menonaktifkan atau mengaktifkan akun mengakhiri semua sesinya. Mengganti peran pemilik menyembunyikan listingnya dari publik.
- Tindakan di atas muncul di Riwayat akun tanpa password.
- **Akun saya:** pengguna mengganti password lewat endpoint yang sama, atau mengubah nama dan email lewat `PATCH /api/users/me`. Perubahan email dan password meminta password saat ini; sesi di perangkat lain berakhir hanya saat password diganti.

## 14. Batasan dan sinkronisasi dengan dokumen lain

- Diagram ini adalah rancangan konseptual dan tidak menggantikan acceptance criteria pada `02-product-backlog.md`.
- Status listing dan entitas pada class diagram harus tetap sinkron dengan `05-data-model.md`.
- Endpoint pada sequence diagram mengikuti `06-api-outline.md` dan ditulis dari sisi browser (dengan prefix `/api`).
- Chat internal, ulasan, dan rating belum dimasukkan sebagai alur inti karena masih termasuk fitur lanjutan atau keputusan terbuka.
- Setiap perubahan pada role, status listing, model kamar, atau visibilitas publik perlu memperbarui diagram dan dokumen terkait.
