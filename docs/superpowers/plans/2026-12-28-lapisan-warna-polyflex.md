# Lapisan warna untuk polyflex: rencana kerja

> Dikerjakan langsung di satu sesi, tugas demi tugas, tes dulu baru kode (superpowers:executing-plans).

**Goal:** Desain berwarna terpecah sendiri menjadi satu potongan siap kirim per warna polyflex.

**Architecture:** Desain digambar ke kanvas dalam posisi tegak dan tidak dicerminkan. `core` memberi label warna pada tiap piksel, lalu membuat garis per lapisan dalam mm. Hasilnya satu `LayoutItem` per lapisan, disusun `pack`, lalu lewat `buildJob` yang sama.

**Spec:** `docs/superpowers/specs/2026-12-28-lapisan-warna-polyflex-design.md`

## Batasan
- Tidak ada pustaka baru. Tidak ada HPGL yang disusun UI. Golden file tidak berubah.
- Paling banyak 8 warna. Tumpukan bawaan 1 mm, 0 sampai 3 mm. Bintik di bawah 1 mm digabung.
- Teks baru lewat `t`, dengan bahasa Inggris di `en.ts`.
- Tidak ada pengiriman ke mesin asli.

## Yang paling mungkin mengganggu pengguna
1. Tepi halus gambar menjadi "warna" sendiri (tugas 1).
2. Dua huruf berdekatan: tumpukan melompati celah kaos dan menjadi serpihan lepas (tugas 1).
3. Lapisan dihitung ulang saat memotong, sehingga yang terkirim bukan yang terlihat (tugas 3).
4. Objek tanpa warna hilang tanpa penjelasan (tugas 3).
5. Tidak semua salinan muat di satu lembar (tugas 3).

## Tugas
1. **`packages/core/src/separate.ts`**, tes `separate.test.ts`.
   - `separate(pixels, o: { scale: number; count?: number }): Separation`, dengan `Separation = { palette: string[]; labels: Uint8Array; width; height }`. Label 0 = tidak ada, label n = `palette[n - 1]`, warna terang lebih dulu.
   - `layerPaths(separation, order: number[], o: { scale: number; overlap: number }): Path[][]`, `order` berisi label dari bawah ke atas.
2. **Penyimpanan**: `LayerSpec` dan `NO_LAYERS` di `apps/web/src/useDesign.ts`, `Content.layers`, `parseLayers` di `project.ts`, tes di `project.test.ts`. Proyek lama mendapat `NO_LAYERS`.
3. **App**: `layers.ts` (menggambar desain, hook `useLayers`, `arrangeLayer`), `LayerPanel.tsx`, sambungan di `App.tsx`, tes di `e2e/layers.spec.ts` dan `english.spec.ts`.
4. **Dokumentasi**: USER_GUIDE, README, ARCHITECTURE, ROADMAP, dan tes yang belum dilakukan di HARDWARE.
