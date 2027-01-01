# Jiplak dari foto, tahap 2 Implementation Plan

**Goal:** hasil jiplakan bisa dirapikan titik demi titik, seperti di Illustrator.

**Architecture:** semua operasi titik adalah fungsi murni di `core/nodes.ts`. `ShapeEditor.tsx` hanya menggambar, memilih, dan memanggilnya. Ruang kerjanya dipakai dua kali: sebagai langkah 3 dari "Jiplak dari foto", dan sebagai "Edit titik" untuk jiplakan yang sudah ada di desain.

**Spec:** `docs/superpowers/specs/2027-01-01-jiplak-foto-design.md`

## Keputusan
- Memilih huruf berlubang seperti "O" ikut memilih lubangnya, karena lubangnya adalah bentuk sendiri di atasnya. Kalau tidak, menggeser "O" akan meninggalkan lubangnya.
- Menarik bentuk yang belum dipilih langsung menggesernya, kecuali bentuk itu menjadi alas bentuk lain. Di atas alas, tarikan menjadi kotak pilih, supaya latar tidak tergeser tanpa sengaja.
- "Haluskan" mengurangi titik sedikit demi sedikit setiap ditekan, jadi tidak perlu angka toleransi.
- "Luruskan garis" untuk dua titik yang tidak bersebelahan memakai jalur yang lebih pendek, dan membuang titik di antaranya.
- Kembali ke langkah 2 dan mengubah warnanya membuat ulang semua bentuk. Itu satu langkah yang bisa diurungkan, jadi hasil rapian tidak hilang.
- "Edit titik" menjaga letak dan ukuran bagian yang tidak diubah, walaupun tepi desainnya berubah.

## Global Constraints
- HPGL dan golden file tidak berubah. Semua garis potong lewat `buildJob`.
- Geometri dalam mm. Foto diproses di browser saja, dan contoh di tes adalah gambar buatan.
- Semua teks ada di `en.ts`. Titik bisa dipilih dan digeser dengan papan ketik.

## Review Focus
- Menghapus hampir semua titik tidak boleh meninggalkan garis tanpa luas atau garis potong yang tersembunyi.
- Tombol Delete dan panah di kotak angka tidak boleh mengubah bentuk.
- Urungkan setelah bentuk dihapus tidak boleh membuat pilihan menunjuk ke bentuk lain.
- Objek yang diputar atau dicerminkan tidak boleh bergeser setelah "Edit titik".
- Menghapus semua bentuk tidak boleh menghasilkan objek kosong di desain.

## Task 1: `core/nodes.ts`
`nearestOn(curve, p)`, `addNode(curve, side, t)`, `moveNodes(curve, picked, by)`, `moveHandle(curve, i, which, to)`, `setSmooth(curve, picked, isSmooth)`, `removeNodes(curve, picked): Curve | null`, `straighten(curve, picked)`, `soften(curve, picked, scale)`, dan `stackOf(shapes)` untuk mencari lubang.
- [x] Unit test: menambah titik tidak mengubah bentuk; menghapus titik di lingkaran tetap hampir lingkaran; garis bergerigi menjadi lurus atau halus; pojok tetap lancip saat satu bentuk dihaluskan.

## Task 2: `ShapeEditor.tsx`
Pilih, Titik, Pena, zoom, geser pandangan, papan ketik.
- [x] Tes browser: geser, tambah, hapus, lancip dan halus, haluskan, luruskan, gambar, urungkan.

## Task 3: langkah 3 dan "Edit titik"
`Room.tsx` untuk kerangkanya, `design.changeDrawing`.
- [x] Tes browser: objek yang diputar tetap di tempatnya, garis potong ikut berubah, bahasa Inggris.

## Task 4: Dokumentasi
USER_GUIDE, ARCHITECTURE, ROADMAP.
