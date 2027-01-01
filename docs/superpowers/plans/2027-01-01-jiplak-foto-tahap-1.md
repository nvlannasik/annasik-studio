# Jiplak dari foto, tahap 1 Implementation Plan

**Goal:** foto yang miring atau melengkung menjadi objek vektor berwarna di desain.

**Architecture:** `core` meratakan foto, memisahkan warnanya dengan `separate` yang sudah ada, lalu mengubah tiap daerah warna menjadi kurva Bezier yang bertumpuk. Ruang kerja `TraceRoom` mengatur pojok dan warnanya. Hasilnya SVG, dan masuk lewat `design.addSvg` yang sudah ada, jadi cetak, potong, kaos, dan lapisan warna tidak berubah.

**Spec:** `docs/superpowers/specs/2027-01-01-jiplak-foto-design.md`

## Global Constraints
- HPGL dan golden file tidak berubah. Semua garis potong lewat `buildJob`.
- Geometri dalam mm. Foto diproses di browser saja.
- Contoh di tes adalah gambar buatan.
- Semua teks ada di `en.ts`.

## Review Focus
- Bentuk yang tertutup warna lain tidak boleh menghasilkan garis potong tersembunyi.
- Kertas di sekitar gambar tidak ikut tercetak atau terpotong, dan lubang "O" tetap lubang.
- Empat pojok yang bersilangan atau bertumpuk tidak boleh membuat app macet.
- Hasil lama tidak boleh menimpa hasil baru saat pengaturan digeser cepat.
- Foto dari HP yang miring karena EXIF harus tampil tegak.

## Task 1: `core/flatten.ts`
`PhotoFrame { corners: [Point x4]; bends: [n x4] }`, `flatten(pixels, frame, width, height): Pixels`, `frameSize(frame)`, `isUsable(frame)`, `evenLight(pixels)`, `isOnPaper(pixels)`.
- [x] Unit test: gambar yang dimiringkan dan dilengkungkan kembali lurus, selisih di bawah 1 piksel.

## Task 2: `core/curves.ts`
`CurveNode { at, before, after, isSmooth }`, `fitCurve(pts, tolerance)`, `toPathData(curves)`. `parsePath` yang sudah ada mengubahnya menjadi garis potong.
- [x] Unit test: lingkaran menjadi sedikit titik halus; kotak menjadi 4 titik lancip; melenceng tidak lebih dari toleransi.

## Task 3: `core/shapes.ts`
`shapesOf(separation, { scale, tolerance, skipped })`, `visibleLines(shapes)`, `shapesToSvg(shapes, size)`. `separate` mendapat `speck`.
- [x] Unit test: huruf di atas kotak, lubang, warna bersebelahan, kertas yang dilewati, garis tersembunyi.

## Task 4: UI
`TraceRoom.tsx`, tombol di menu tambah objek dan di panel Gambar, unduh SVG berwarna.
- [ ] Tes browser: foto buatan yang miring menjadi objek dengan ukuran dan warna yang benar, juga dalam bahasa Inggris.

## Task 5: Dokumentasi
USER_GUIDE, README, ARCHITECTURE, ROADMAP.
