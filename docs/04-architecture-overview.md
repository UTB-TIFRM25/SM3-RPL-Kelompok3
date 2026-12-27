# Gambaran Arsitektur

**Status:** diselaraskan dengan implementasi pada 2026-12-27. Stack (DEC-002/003), autentikasi (DEC-004), dan object storage (DEC-005/006) sudah diputuskan; penyedia peta (DEC-016) juga sudah; hosting produksi dan notifikasi masih terbuka.

## 1. Prinsip arsitektur
- Mulai sederhana untuk MVP dan hindari pemecahan microservices sebelum ada kebutuhan nyata.
- Pisahkan antarmuka pengguna, backend API, database relasional, dan penyimpanan foto secara logis.
- Otorisasi dan validasi harus dilakukan di backend.
- Listing publik hanya berasal dari data yang lolos moderasi.
- Simpan rahasia di secret manager/environment yang sesuai, bukan di repository.
- Sediakan logging, monitoring, backup, dan pipeline deployment sejak awal.

## 2. Komponen logis

```mermaid
flowchart TD
    U[Pencari Kos / Pemilik / Admin] --> FE[Web Frontend]
    FE --> API[FastAPI - Python REST API]
    API --> DB[(PostgreSQL)]
    API --> OBJ[Backblaze B2 - foto privat]
    FE -->|gambar peta| MAP[OpenFreeMap - data OpenStreetMap]
    API -->|nama area| GEO[Nominatim - data OpenStreetMap]
    API -->|saran area| PHO[Photon - data OpenStreetMap]
    API -.-> MSG[Chat internal - belum ada]
    FE -->|tautan wa.me| WA[WhatsApp]
    CI[GitHub Actions - tes dan image Docker] --> FE
    CI --> API
```

## 3. Stack MVP
Stack berikut dipilih untuk kebutuhan web responsif, pencarian listing publik, serta dashboard pemilik dan admin. Tim dapat mengajukan hambatan kompetensi selama implementasi; perubahan stack lintas proyek harus dicatat dan disetujui.

| Lapisan | Teknologi | Peran dan alasan |
|---|---|---|
| Frontend | React + TypeScript + Vite | Antarmuka web responsif berbasis komponen; TypeScript membantu menjaga kontrak data, sedangkan Vite memberi siklus development dan build yang ringan. |
| Routing frontend | React Router | Memisahkan pencarian (`/`), dashboard pemilik (`/owner`), dashboard admin (`/admin`, `/admin/listing`, `/admin/users`, `/admin/riwayat`), dan akun sendiri (`/akun`). Detail listing dan login berupa dialog. |
| Styling | CSS biasa dengan custom properties | Satu stylesheet utama (`Discovery.css`) dengan token warna, tanpa framework styling. |
| Backend | Python + FastAPI | REST API modular dengan validasi request/response dan dokumentasi OpenAPI otomatis. |
| Validasi dan kontrak API | Pydantic | Memvalidasi payload di batas API dan menjaga skema respons konsisten. |
| ORM dan migrasi | SQLAlchemy 2 + Alembic | Memetakan model relasional dan mengelola perubahan skema database secara versioned. |
| Database | PostgreSQL | Database relasional untuk akun, listing, kamar, fasilitas, moderasi, dan riwayat perubahan. |
| Pengujian | pytest; Vitest untuk frontend; Playwright untuk alur kritis | Memisahkan pengujian unit/API, komponen, dan alur browser end-to-end. Mulai dari cakupan alur MVP. |

Gunakan **modular monolith** untuk MVP: satu aplikasi FastAPI. Saat ini seluruh endpoint berada di `apps/api/app/main.py` dan sebagian besar UI di `apps/web/src/App.tsx`; halaman akun ada di `AccountPage.tsx`, `AdminUsers.tsx`, dan `AdminHistory.tsx`. Pisahkan layanan hanya jika beban atau kebutuhan operasional nyata mengharuskannya. Kontrak request/response tersedia melalui OpenAPI.

Frontend Vite menghasilkan aset statis yang dilayani container Nginx; Nginx meneruskan `/api/*` ke API dengan prefix `/api` dilepas. SSR belum direkomendasikan karena belum menjadi kebutuhan eksplisit; evaluasi Next.js/prerender bila SEO listing publik menjadi sasaran produk.

Foto disimpan di bucket privat Backblaze B2 dan dibaca melalui URL sementara (5 menit). Peta digambar di browser dengan MapLibre GL JS; gambarnya diambil langsung dari OpenFreeMap tanpa kunci API, sehingga perangkat pengguna membutuhkan internet. Nama area listing diambil API dari Nominatim (DEC-017), dengan jeda satu detik dan cache di memori. Saran area pada pencarian berasal dari Photon (DEC-018). Penyedia hosting produksi dan notifikasi belum dipilih. Di lokal, gunakan layanan development yang tidak berisi data produksi.

## 4. Lingkungan
Saat ini yang tersedia adalah `local` dan satu deployment uji di jaringan lokal melalui HTTP. Target minimum sebelum pilot:
- `local`: pengembangan lokal.
- `dev`: integrasi developer.
- `test/staging`: validasi QA/UAT.
- `production`: pengguna sebenarnya.

Setiap lingkungan menggunakan konfigurasi dan kredensial terpisah. Data produksi tidak boleh disalin ke non-produksi tanpa proses anonimisasi dan persetujuan.

## 5. Data dan storage
- Database relasional menyimpan akun, listing, kamar, fasilitas, sesi login, status listing, audit perubahan listing, riwayat moderasi, dan riwayat tindakan terhadap akun. Ulasan belum ada.
- Object storage menyimpan file foto; database menyimpan key/URL dan metadata.
- Jangan mengandalkan filesystem container yang ephemeral untuk foto atau data penting.
- Batas upload: 10 MB per foto, 10 foto per listing, JPEG/PNG/WebP. Backup database, lifecycle object, dan biaya penyimpanan belum ditetapkan.

## 6. Keamanan
- Password di-hash dengan Argon2. Password sementara dari admin wajib diganti saat pertama masuk; API menolak endpoint lain sampai diganti.
- Menonaktifkan, mereset, atau menghapus akun langsung mengakhiri semua sesinya. Admin tidak dapat mengubah akunnya sendiri dari Kelola user, sehingga selalu ada minimal satu admin.
- Sesi memakai cookie `HttpOnly` berisi token opaque, berlaku 12 jam; database hanya menyimpan hash token. Atribut `Secure` aktif kecuali `KOSTARA_ENV=development`.
- Mutasi memerlukan token CSRF dan Origin yang sama.
- Per menit: login 5 kali per email, registrasi 10 kali per alamat IP, dan pemeriksaan password saat ini 5 kali per akun. Batas ini in-memory per proses; perlu penguatan sebelum multi-replica.
- Dokumentasi interaktif API (`/api/docs`) masih terbuka; penutupannya di production perlu diputuskan pada SPEC-060.
- Role dan ownership diperiksa di setiap operasi privat. Perubahan listing memeriksa ulang status akun pemilik di bawah kunci database.
- Upload dibatasi berdasarkan ukuran, ekstensi, MIME type, dan validasi konten.
- Jangan mencatat password, token, session ID, atau data pribadi sensitif dalam log.
- Sediakan mekanisme pelaporan listing dan moderasi jika disepakati.
- Terapkan HTTPS di lingkungan staging/production.

## 7. API dan versi
- Endpoint belum memakai prefix versi; browser memanggil `/api/...`.
- Error memakai format bawaan FastAPI (`detail`).
- Dokumentasikan kontrak request/response.
- Perubahan breaking perlu versi atau strategi migrasi yang jelas.
- Lihat `06-api-outline.md` untuk daftar endpoint.

## 8. Observability dan operasional
Tersedia: endpoint readiness `/health`. Target SPEC-060:
- Log terstruktur dengan request/correlation ID.
- Metrik request rate, latency, error rate, dan penggunaan resource.
- Alert untuk error rate tinggi, database tidak tersedia, dan kapasitas storage.
- Backup terjadwal serta uji restore.
- Runbook untuk deployment, rollback, pemulihan backup, dan insiden.

## 9. CI/CD
Tersedia: lint/typecheck, tes unit dan API, build web, migration terhadap PostgreSQL, serta build dan publish image Docker. E2E Playwright dijalankan manual. Belum ada security scan, deploy otomatis, dan smoke test setelah deploy. Target:
1. Lint dan format check.
2. Unit test.
3. Dependency/security scan.
4. Build artefak/image.
5. Integration test di pipeline atau environment test.
6. Deploy ke staging.
7. Smoke test.
8. Persetujuan dan deployment produksi sesuai kebijakan.
9. Rollback dengan versi artefak sebelumnya.

## 10. Keputusan yang belum final
- Hosting produksi, domain, dan strategi deployment.
- Kanal notifikasi, termasuk pemulihan password lewat email.
- Target performa, availability, RPO/RTO.
- Kebijakan retensi dan privasi, termasuk data listing yang diarsipkan setelah akunnya dihapus.

Catat keputusan final di `08-decisions-and-open-questions.md`.
