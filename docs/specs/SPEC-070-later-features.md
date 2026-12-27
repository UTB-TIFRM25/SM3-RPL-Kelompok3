# SPEC-070 — Fitur Lanjutan

**Status:** Deferred — jangan mulai sebelum keputusan produk/provider dan prioritas disetujui
**Fase:** 8 — Fitur lanjutan
**Tanggal diperbarui:** 2026-12-27
**Sumber:** KOS-016–018, API Outline, Product Backlog

## Tujuan

Mengelompokkan komunikasi dan ulasan sebagai pilihan setelah MVP, masing-masing dengan spec turunan atau revisi scope yang disetujui.

## Scope kandidat

- Peta dan jarak (KOS-014–015): sudah dipisahkan ke [SPEC-120](SPEC-120-map-location.md).
- Chat (KOS-016): kontak WhatsApp sudah dipisahkan ke [SPEC-080](SPEC-080-owner-contact.md). Chat internal memerlukan spec terpisah untuk anggota percakapan, abuse/report, retensi, dan notifikasi.
- Ulasan/rating (KOS-017–018): butuh kebijakan kelayakan penghuni, anti-duplikasi, moderasi, pelaporan, dan retensi.

## Acceptance gate sebelum dipecah

- [ ] Klien memilih fitur dan prioritas; tidak dianggap bagian MVP aktif secara default.
- [ ] Nilai pengguna, risiko privasi/abuse, biaya provider, dan dampak operasional disepakati.
- [ ] Setiap kapabilitas dipisah menjadi spec sendiri bila alur, role, data, atau integrasinya dapat diuji secara mandiri.
- [ ] API/data model, acceptance criteria, rencana tes, dan implementation log disiapkan sebelum coding.

## Dependensi dan pertanyaan terbuka

- Fase MVP dan SPEC-060 tidak harus selesai untuk discovery; tetapi fitur tidak boleh mengganggu scope pilot yang disepakati.
- KOS-016–018 tetap pada status prioritas P1; roadmap tidak menjanjikan tanggal delivery.

## Riwayat perubahan spec

| Versi | Tanggal | Perubahan | Disetujui oleh |
|---|---|---|---|
| 0.1 | 2026-12-10 | Scope kandidat ditandai deferred | Menunggu keputusan klien |
| 0.2 | 2026-12-27 | Peta dan jarak dipisahkan ke SPEC-120. | Klien (DEC-016) |
