# Kartu tahap 3 (stiker) Implementation Plan

**Goal:** kartu dari satu layout dan satu tabel menjadi lembar stiker A4 yang dicetak, lalu dipotong mesin mengikuti tandanya.

**Architecture:** Lembar stiker adalah desain sementara yang dibuat dari kartu: satu objek per stiker, dengan tepi stiker sebagai satu-satunya garis potong dan kartunya sebagai gambar di atasnya. Objek itu masuk ke alur yang sudah ada (`buildJob`, tanda, pulpen, `PrintSheet`), dengan setelan lembar yang tetap. Lembar itu tidak bisa diedit dan tidak disimpan. Setelan pisaunya milik bahan "Stiker hasil print", jadi bahan desain potong tidak ikut berubah.

**Spec:** `docs/superpowers/specs/2026-12-31-kartu-design.md`, bagian "Stiker kartu".

## Global Constraints
- Yang dipotong hanya tepi stiker, lewat `buildJob`. Golden file tidak berubah.
- Stiker lebih kecil 0,5 mm di tiap sisi (0 sampai 2). Lebihan warna 1 mm (0 sampai 2, sejauh lebihan kartunya). Jarak antarstiker minimal dua kali lebihan, dan tidak kurang dari 2 mm karena overcut.
- Lembarnya A4. Tidak ada yang menutupi tanda atau masuk ke 1,5 cm terakhir.
- Setiap lembar dicetak, dicatat tandanya, dan dipotong sendiri. Pindah lembar menghapus catatan tanda, dan app tidak pernah pindah sendiri.
- Tes hanya memakai mesin tiruan. Semua teks ada di `en.ts`.

## Review Focus
- Catatan tanda dari desain potong tidak boleh dipakai untuk memotong lembar stiker, dan sebaliknya.
- Tanpa tanda tercatat, lembar stiker tidak bisa dipotong, juga kalau arah gulungannya sumbu Y.
- Tombol Delete, panah, dan pilih semua tidak boleh mengubah kartu yang sedang tidak terlihat.
- Setelan pisau yang diubah di lembar stiker tidak boleh mengubah setelan vinyl atau polyflex.
- Foto orang tidak boleh tertukar, juga kalau stikernya lebih banyak dari foto yang disimpan di memori.

## Task 1: Susunan lembar
`stickers.ts` (`outlineOf`, `placesOnSheet`, `inSheets`, `forStickers`), `settings.ts` (`cardSticker`, `stickerInset`, `stickerCopies`, `asKind`, `changeAs`).
- [x] Unit test: tidak bertumpuk, tidak menyentuh tanda, tidak keluar lembar, untuk kartu rebah, tegak, kecil, dan terlalu besar; setelan jenis bahan lain tidak berubah.

## Task 2: Gambar di stiker
`useDesign.ts` (`Face`, `cardsFor(rows, isBack)`), `pictures.ts`, `useStickers.ts`, `PrintSheet.tsx` (kartu di dalam stiker tetap vektor).

## Task 3: UI
`CardChoice.tsx` (dipakai cetak kartu dan stiker), `StickerPanel.tsx`, `CardPanel.tsx`, `CardFooter.tsx`, `App.tsx`.
- [x] Tes browser: warna di lembar cetak ada di tempat garis potongnya; dua lembar dipotong terpisah dan tandanya dicatat ulang; tanda desain lain tidak terbawa; pulpen; kedua bahasa.

## Task 4: Dokumentasi
USER_GUIDE, README, ARCHITECTURE, ROADMAP.
