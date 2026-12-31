# Kartu tahap 1, layout dan cetak: rencana kerja

> Dikerjakan langsung di satu sesi, tugas demi tugas, tes dulu baru kode (superpowers:executing-plans).

**Goal:** Kartu satu atau dua sisi bisa didesain di editor yang ada dan dicetak satu per satu dalam ukuran asli.

**Architecture:** `Content.card` menandai proyek kartu. Halamannya adalah kartu ditambah lebihan warna, dan objeknya tetap `DesignObject` dengan nol di pojok halaman itu. `Preview` menggambar kartu sebagai ganti bahan, dan `PrintSheet` mencetak potongan halaman itu.

**Spec:** `docs/superpowers/specs/2026-12-31-kartu-design.md`

## Batasan
- Kartu baru 85,6 x 54 mm, sudut 3 mm, satu sisi. Lebihan warna 2 mm, garis aman 3 mm.
- Geser cetakan paling jauh 5 mm, per 0,1 mm, disimpan di setelan.
- Tidak ada pustaka baru. Golden file tidak berubah. Tidak ada pengiriman ke mesin.
- Proyek kartu memakai `version` 2, proyek biasa tetap 1.
- Teks baru lewat `t`, dengan bahasa Inggris di `en.ts`.

## Yang paling mungkin mengganggu pengguna
1. Foto dengan latar ramai ditolak trace (tugas 2).
2. Mengetik nama yang lebih panjang menggeser teks dari tepinya (tugas 1).
3. Kartu diputar tegak, dan latarnya tidak lagi menutup kartu (tugas 1).
4. Objek di sisi lain ikut terhapus atau hilang saat menyembunyikan, menyimpan, atau mengurungkan (tugas 1 dan 3).
5. Isi kartu terpotong pisau kalau mesin sedang terhubung (tugas 3).

## Tugas
1. **Isi proyek.** `apps/web/src/card.ts` (baru), `useDesign.ts`, `project.ts`, `core/arrange.ts`. Tes di `card.test.ts`, `project.test.ts`, `arrange.test.ts`.
   - `Card = { width; height; radius; hasBack }`, `CARD_BLEED_MM = 2`, `CARD_SAFE_MM = 3`, `NEW_CARD`, `pageOf(card)`, `safeOf(card)`, `paperOf(card)`, `cardSnapLines(card)`.
   - `resizeCard(objects, from, to)`: tengah kartu tetap tengah, dan bentuk yang menutup seluruh halaman tetap menutupnya.
   - `DesignObject.cardBack` dan `DesignObject.photo: Photo = { data; zoom; x; y }`. `zoom` 1 sampai 5, `x` dan `y` 0 sampai 1.
   - Objek baru di kartu: di tengah, `printOnly`, berwarna, di sisi yang terlihat. Teks yang berubah memegang tepinya sesuai `align`.
   - `SnapLines.more?: number[]`: garis tambahan untuk kedua tepi objek.
2. **Bingkai gambar.** `pictures.ts` (`photoPlace(photo, picture, box)`, `clip: Path[]`), `PrintSheet.tsx`, `PhotoPanel.tsx` (baru). Gambar mengisi bingkai tanpa gepeng, dipotong mengikuti bentuknya, dan tidak pernah lewat trace.
3. **Editor.** `Preview` mendapat `card`. `TopBar`: menu **Baru** dengan **Desain** dan **Kartu**, lalu **Depan** dan **Belakang**. `App`, `Inspector`, `TextPanel`, `ColorPanel`, `ObjectList` menyembunyikan yang hanya untuk memotong. Tidak ada tombol potong atau geser pisau di proyek kartu.
4. **Cetak.** `CardPanel.tsx` (baru) dan `CardTest.tsx` (baru). `PrintSheet` mendapat `page: { width; height; transform }`. Kertasnya dibulatkan ke mm penuh ke atas, jadi 86 x 54.
5. **Dokumentasi** dan tes browser di `e2e/card.spec.ts` dan `english.spec.ts`.
