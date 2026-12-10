# Gambaran Arsitektur Awal

**Status:** stack MVP disetujui klien pada 2026-12-10; hosting, autentikasi, dan provider layanan masih terbuka.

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
    API --> OBJ[Object Storage Foto]
    API --> MAP[Provider Peta - opsional]
    API --> MSG[Chat / Kanal Kontak - opsi]
    OPS[CI/CD dan Observability] --> FE
    OPS --> API
```

## 3. Stack MVP yang direkomendasikan
Stack berikut dipilih untuk kebutuhan web responsif, pencarian listing publik, serta dashboard pemilik dan admin. Tim dapat mengajukan hambatan kompetensi selama implementasi; perubahan stack lintas proyek harus dicatat dan disetujui.

| Lapisan | Teknologi | Peran dan alasan |
|---|---|---|
| Frontend | React + TypeScript + Vite | Antarmuka web responsif berbasis komponen; TypeScript membantu menjaga kontrak data, sedangkan Vite memberi siklus development dan build yang ringan. |
| Routing frontend | React Router | Memisahkan halaman pencarian/detail, autentikasi, dashboard pemilik, dan moderasi admin. |
| Styling | CSS Modules dan design tokens | Menjaga gaya per komponen tanpa menambah framework styling sebelum kebutuhan tim jelas. |
| Backend | Python + FastAPI | REST API modular dengan validasi request/response dan dokumentasi OpenAPI otomatis. |
| Validasi dan kontrak API | Pydantic | Memvalidasi payload di batas API dan menjaga skema respons konsisten. |
| ORM dan migrasi | SQLAlchemy 2 + Alembic | Memetakan model relasional dan mengelola perubahan skema database secara versioned. |
| Database | PostgreSQL | Database relasional untuk akun, listing, kamar, fasilitas, moderasi, dan audit perubahan. |
| Pengujian | pytest; Vitest untuk frontend; Playwright untuk alur kritis | Memisahkan pengujian unit/API, komponen, dan alur browser end-to-end. Mulai dari cakupan alur MVP. |

Gunakan **modular monolith** untuk MVP: satu aplikasi FastAPI dengan modul akun, listing, kamar, moderasi, dan kontak. Pisahkan layanan hanya jika beban atau kebutuhan operasional nyata mengharuskannya. Versikan endpoint di `/api/v1`; kontrak request/response dijaga melalui OpenAPI.

Frontend Vite menghasilkan aset statis yang dapat dilayani lewat hosting web/CDN dan mengakses API melalui HTTPS. SSR belum direkomendasikan karena belum menjadi kebutuhan eksplisit; evaluasi Next.js/prerender bila SEO listing publik menjadi sasaran produk.

Penyedia hosting, mekanisme autentikasi, object storage, peta, dan notifikasi belum dipilih. Jangan menyimpan foto penting di filesystem ephemeral; gunakan object storage pada staging/production setelah provider dan biaya disetujui. Di lokal, gunakan layanan development yang tidak berisi data produksi.

## 4. Lingkungan
Usulan minimum:
- `local`: pengembangan lokal.
- `dev`: integrasi developer.
- `test/staging`: validasi QA/UAT.
- `production`: pengguna sebenarnya.

Setiap lingkungan menggunakan konfigurasi dan kredensial terpisah. Data produksi tidak boleh disalin ke non-produksi tanpa proses anonimisasi dan persetujuan.

## 5. Data dan storage
- Database relasional menyimpan akun, listing, kamar, fasilitas, status moderasi, dan ulasan.
- Object storage menyimpan file foto; database menyimpan key/URL dan metadata.
- Jangan mengandalkan filesystem container yang ephemeral untuk foto atau data penting.
- Tentukan backup database, lifecycle object, batas upload, dan biaya penyimpanan.

## 6. Keamanan awal
- Hash password menggunakan algoritma yang direkomendasikan framework.
- Gunakan session cookie aman atau token dengan lifecycle yang terdefinisi.
- Proteksi CSRF jika menggunakan cookie berbasis sesi; mitigasi XSS dan validasi input.
- Rate-limit endpoint login, registrasi, dan operasi yang rawan disalahgunakan.
- Periksa role dan ownership di setiap operasi privat.
- Batasi upload berdasarkan ukuran, ekstensi, MIME type, dan validasi konten.
- Jangan mencatat password, token, session ID, atau data pribadi sensitif dalam log.
- Sediakan mekanisme pelaporan listing dan moderasi jika disepakati.
- Terapkan HTTPS di lingkungan staging/production.

## 7. API dan versi
- Gunakan prefix API berversi, misalnya `/api/v1`.
- Konsisten menggunakan kode status HTTP dan format error.
- Dokumentasikan kontrak request/response.
- Perubahan breaking perlu versi atau strategi migrasi yang jelas.
- Lihat `06-api-outline.md` untuk daftar endpoint awal.

## 8. Observability dan operasional
- Health/readiness endpoint.
- Log terstruktur dengan request/correlation ID.
- Metrik request rate, latency, error rate, dan penggunaan resource.
- Alert untuk error rate tinggi, database tidak tersedia, dan kapasitas storage.
- Backup terjadwal serta uji restore.
- Runbook untuk deployment, rollback, pemulihan backup, dan insiden.

## 9. CI/CD minimal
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
- Persetujuan tim terhadap stack React + TypeScript + Vite, FastAPI, dan PostgreSQL serta kesiapan anggota tim menggunakannya.
- Hosting, domain, dan strategi deployment.
- Mekanisme autentikasi.
- Provider object storage dan batas upload.
- Provider peta dan kebijakan API key/biayanya.
- Chat internal atau kontak eksternal.
- Kanal notifikasi.
- Target performa, availability, RPO/RTO.
- Kebijakan retensi, privasi, dan penghapusan akun.

Catat keputusan final di `08-decisions-and-open-questions.md`.
