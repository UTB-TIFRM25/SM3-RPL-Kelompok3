# UML dan Diagram Alur — Aplikasi Kostara

**Status:** rancangan awal untuk validasi

Dokumen ini melengkapi PRD, product backlog, arsitektur, dan model data Kostara dengan empat diagram untuk MVP. Diagram menggunakan Mermaid agar dapat dirender langsung oleh platform yang mendukung Markdown Mermaid.

## 1. Use Case Diagram

```mermaid
flowchart LR
    Seeker["Pencari Kos"]
    Owner["Pemilik Kos"]
    Admin["Admin"]

    subgraph Kostara["Sistem Kostara"]
        UC1((Registrasi / Login))
        UC2((Melihat daftar kos))
        UC3((Mencari dan memfilter kos))
        UC4((Melihat detail kos))
        UC5((Menghubungi pemilik))
        UC6((Mengelola listing))
        UC7((Mengunggah foto))
        UC8((Mengelola kamar dan ketersediaan))
        UC9((Mengirim listing untuk verifikasi))
        UC10((Melihat antrean verifikasi))
        UC11((Menyetujui listing))
        UC12((Menolak atau meminta revisi))
    end

    Seeker --> UC1
    Seeker --> UC2
    Seeker --> UC3
    Seeker --> UC4
    Seeker --> UC5

    Owner --> UC1
    Owner --> UC6
    Owner --> UC7
    Owner --> UC8
    Owner --> UC9

    Admin --> UC1
    Admin --> UC10
    Admin --> UC11
    Admin --> UC12

    UC3 -. menggunakan hasil .-> UC2
    UC4 -. dibuka dari .-> UC2
    UC9 -. mengubah status menjadi pending_review .-> UC10
    UC11 -. membuat listing tampil publik .-> UC2
    UC12 -. mengembalikan listing untuk perbaikan .-> UC6
```

### Penjelasan

- **Pencari kos** dapat membuat akun atau login, melihat listing yang sudah disetujui, menggunakan pencarian dan filter, membuka detail kos, serta menghubungi pemilik melalui kanal yang diputuskan untuk MVP.
- **Pemilik kos** menggunakan akun terautentikasi untuk membuat dan memperbarui listing, mengunggah foto, mengelola kamar, memperbarui ketersediaan, dan mengirim listing untuk diverifikasi.
- **Admin** melihat antrean listing berstatus `pending_review`, kemudian menyetujui, menolak, atau meminta revisi. Penolakan dan revisi harus memiliki alasan.
- Relasi putus-putus menunjukkan ketergantungan alur, bukan hak akses baru. Contohnya, pencarian bekerja terhadap daftar kos dan detail biasanya dibuka dari hasil daftar.
- Use case ini sengaja membatasi fitur pada MVP. Peta, chat internal, ulasan, dan rating dapat ditambahkan sebagai use case lanjutan setelah keputusan produk ditetapkan.

## 2. Class Diagram

```mermaid
classDiagram
    class User {
        +UUID id
        +string name
        +string email
        +string passwordHash
        +Role role
        +UserStatus status
        +register()
        +login()
    }

    class Property {
        +UUID id
        +UUID ownerId
        +string name
        +string description
        +string addressText
        +decimal priceAmount
        +string pricePeriod
        +PropertyStatus status
        +datetime lastAvailabilityUpdateAt
        +create()
        +update()
        +submitForReview()
    }

    class Room {
        +UUID id
        +UUID propertyId
        +string roomType
        +decimal priceAmount
        +int quantityTotal
        +int quantityAvailable
        +AvailabilityStatus availabilityStatus
        +updateAvailability()
    }

    class Facility {
        +UUID id
        +string name
        +string description
    }

    class PropertyPhoto {
        +UUID id
        +UUID propertyId
        +string objectKey
        +string caption
        +int sortOrder
        +upload()
        +delete()
    }

    class ModerationEvent {
        +UUID id
        +UUID propertyId
        +UUID adminId
        +ModerationAction action
        +string reason
        +datetime createdAt
        +record()
    }

    User "1" --> "0..*" Property : owns
    Property "1" *-- "0..*" Room : contains
    Property "1" *-- "0..*" PropertyPhoto : has
    Property "*" -- "*" Facility : provides
    Property "1" --> "0..*" ModerationEvent : has history
    User "1" --> "0..*" ModerationEvent : performs as admin
```

### Penjelasan

- **User** menyimpan identitas dan role. Satu user dapat memiliki banyak listing jika kebijakan bisnis mengizinkannya; kepemilikan tetap diperiksa di server.
- **Property** adalah entitas listing kos. `status` mengendalikan visibilitas, misalnya `draft`, `pending_review`, `approved`, `rejected`, `needs_revision`, atau `archived`.
- **Room** menyimpan informasi kamar atau tipe kamar beserta jumlah dan ketersediaannya. Tim harus memilih satu model utama: kamar individual atau jumlah agregat per tipe.
- **Facility** berelasi many-to-many dengan `Property`; implementasi fisiknya menggunakan tabel penghubung `property_facilities` seperti pada model data.
- **PropertyPhoto** menyimpan metadata dan referensi object storage. File foto tidak disimpan sebagai data arbitrer di web root.
- **ModerationEvent** menjadi audit trail keputusan admin, termasuk aktor, waktu, tindakan, dan alasan.
- Garis tebal `*--` menunjukkan komposisi konseptual: kamar dan foto berada dalam konteks listing. Relasi ini tetap perlu diwujudkan dengan foreign key dan aturan penghapusan yang disepakati.
- Diagram ini menggambarkan domain, bukan kelas framework. Detail repository, controller, DTO, dan service dapat ditambahkan setelah stack teknologi dipilih.

## 3. Sequence Diagram — Pengajuan dan Verifikasi Listing

```mermaid
sequenceDiagram
    actor Owner as Pemilik Kos
    participant UI as Web Frontend
    participant API as Backend API
    participant DB as Database
    participant Storage as Object Storage
    actor Admin as Admin

    Owner->>UI: Isi data listing dan kamar
    UI->>API: POST /api/v1/owner/properties
    API->>API: Autentikasi, validasi, cek role owner
    API->>DB: Simpan property berstatus draft
    DB-->>API: Property tersimpan
    API-->>UI: 201 Created + property

    Owner->>UI: Unggah foto
    UI->>API: POST /properties/{id}/photos
    API->>API: Cek ownership dan validasi file
    API->>Storage: Simpan file foto
    Storage-->>API: object_key / URL
    API->>DB: Simpan metadata foto
    DB-->>API: Metadata tersimpan
    API-->>UI: 201 Created + photo metadata

    Owner->>UI: Kirim listing untuk verifikasi
    UI->>API: POST /properties/{id}/submit-review
    API->>API: Cek field wajib dan ownership
    API->>DB: Ubah status menjadi pending_review
    DB-->>API: Status tersimpan
    API-->>UI: 200 OK + pending_review

    Admin->>UI: Buka antrean verifikasi
    UI->>API: GET /api/v1/admin/properties?status=pending_review
    API->>API: Autentikasi dan cek role admin
    API->>DB: Ambil listing pending_review
    DB-->>API: Daftar listing
    API-->>UI: 200 OK + daftar listing

    Admin->>UI: Setujui listing
    UI->>API: POST /properties/{id}/approve
    API->>API: Cek role admin dan status listing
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

## 4. Activity Diagram — Pencarian Kos hingga Membuka Detail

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
    Contact -- Ya --> Channel[Tampilkan kanal kontak yang disetujui]
    Channel --> End
    Contact -- Tidak --> End
```

### Penjelasan

- Proses dimulai tanpa mewajibkan login, sesuai usulan bahwa daftar publik dapat diakses pengunjung. Keputusan final tetap dicatat di dokumen pertanyaan terbuka.
- Sistem hanya meminta dan menampilkan listing berstatus `approved`. Filter dan pencarian diproses backend menggunakan parameter yang diizinkan, bukan query SQL mentah dari input pengguna.
- Ada jalur khusus untuk error request, daftar kosong, hasil pencarian kosong, dan parameter tidak valid. Keempat kondisi ini penting agar pengguna tidak melihat halaman kosong tanpa informasi.
- Setelah pengguna memilih listing, backend tetap memeriksa status publik. Pemeriksaan kedua mencegah listing yang berubah status atau tidak berwenang tetap tampil melalui URL langsung.
- Detail kos memuat informasi utama: nama, deskripsi, harga, fasilitas, foto, lokasi, ketersediaan, dan waktu pembaruan jika tersedia.
- Kanal kontak dibuat sebagai langkah terpisah karena keputusan produk belum final: dapat berupa nomor/link eksternal atau chat internal.

## 5. Batasan dan sinkronisasi dengan dokumen lain

- Diagram ini adalah rancangan konseptual dan tidak menggantikan acceptance criteria pada `02-product-backlog.md`.
- Status listing dan entitas pada class diagram harus tetap sinkron dengan `05-data-model.md`.
- Endpoint pada sequence diagram mengikuti pola awal di `06-api-outline.md`; nama endpoint dapat berubah setelah framework dan autentikasi dipilih.
- Peta, chat internal, ulasan, dan rating belum dimasukkan sebagai alur inti karena masih termasuk fitur lanjutan atau keputusan terbuka.
- Setiap perubahan pada role, status listing, model kamar, atau visibilitas publik perlu memperbarui diagram dan dokumen terkait.