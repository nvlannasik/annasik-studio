# Jiplak dari foto

Disetujui Noval 1 Jan 2027. Cara B dipilih Noval, dengan syarat hasil jiplakan bisa dirapikan sendiri titik demi titik.

## Tujuan
Client sering datang hanya dengan foto: stiker lama, spanduk, atau gambar di kertas. Sekarang Noval menjiplaknya dengan tangan di aplikasi lain supaya bisa diubah, dicetak, dan dipotong. App ini harus bisa mengerjakan sebagian besar otomatis, dan sisanya bisa dirapikan di tempat yang sama.

**Berhasil kalau:** foto stiker dua warna yang miring menjadi desain yang tajam, tulisannya bisa diketik ulang, dan bagian yang kurang halus bisa dibetulkan tanpa pindah aplikasi.

**Tidak termasuk:** membaca tulisan otomatis (salah satu angka di nomor telepon itu fatal), gradasi dan foto orang, menggabung atau memotong bentuk (union, subtract), efek, dan layanan luar atau AI. Foto tidak meninggalkan browser.

## Yang sudah dicoba (skrip sekali pakai, 1 Jan 2027)
Foto stiker biru putih yang menempel di tiang, 899 x 1599 piksel.
- Empat pojok ditambah satu titik lengkung di tiap sisi cukup untuk meratakannya. Tanpa titik lengkung, barisnya tetap melengkung.
- `separate` di `core` benar kalau jumlah warnanya 2. Kalau menebak sendiri, hasilnya 4 warna, karena bagian yang kena bayangan dianggap warna lain. Mengaburkan foto dulu menghapus tulisan kecil.
- Font dicocokkan per huruf dengan 442 font dalam 4 detik. Lima dari 6 baris mendapat font yang tampak cocok. Satu baris gagal karena hurufnya terlalu kecil. Mencocokkan sebaris penuh tidak berhasil, karena jarak huruf ikut mengganggu.
- Nomor telepon di foto itu dirampingkan sampai sepertiga lebar huruf aslinya.
- Gambar tangan di kertas dengan bayangan di separuh kertas: tanpa perata cahaya, bayangannya menjadi bentuk sendiri. Setelah dibagi dengan terang kertas di sekitarnya, bayangan hilang dan garisnya utuh.

## Cara kerja
Ruang kerja sendiri, dibuka dari "Jiplak dari foto", dengan tiga langkah. Foto yang sudah lurus tetap terlihat samar di belakang.

```
┌ Jiplak dari foto ──────────────────────────────────────────┐
│  1 Luruskan  ›  2 Warna  ›  3 Rapikan       Batal  Selesai │
├──────────────────────────────────────────┬─────────────────┤
│                                          │ [Pilih] [Titik] │
│     ■────────○                           │ [Gambar]        │
│     │         \                          │ Titik: lancip   │
│     │          ■   ○ = gagang lengkung   │       / halus   │
│     ■─────────■    ■ = titik             │ Haluskan        │
│                                          │ Luruskan garis  │
│  (foto samar di belakang)                │ Ganti jadi teks │
│                                          │ Foto: samar ──● │
└──────────────────────────────────────────┴─────────────────┘
```

1. **Luruskan.** Empat pojok dan empat titik lengkung digeser di atas foto. Lebar sebenarnya diisi dalam satuan app, dan tingginya ditebak dari bentuk di foto tetapi bisa diubah. "Foto sudah lurus" melewatinya.
2. **Warna.** Jumlah warna 2 sampai 8, mulai dari 2, hasilnya langsung terlihat. Warna bisa diganti, dan warna yang tidak perlu (misalnya kertasnya) bisa tidak diikutkan. Kehalusan garis dan "buang bintik" bisa diatur. "Ratakan cahaya" menghapus bayangan di kertas; nyala sendiri kalau tepi fotonya tampak seperti kertas.
3. **Rapikan.**
   - **Pilih:** bentuk dipilih, digeser, dihapus, atau diganti warnanya.
   - **Titik:** titik digeser, ditambah (klik di garis), dan dihapus. Gagang lengkung digeser. Titik diubah antara lancip dan halus. Beberapa titik bisa dipilih sekaligus.
   - **Haluskan:** bagian yang dipilih dibuat ulang dengan titik lebih sedikit.
   - **Luruskan garis:** di antara dua titik menjadi garis lurus.
   - **Gambar:** bentuk baru titik demi titik, untuk bagian yang tidak terbaca.
   - **Ganti jadi teks:** pilih satu baris huruf, ketik isinya. App memilih font, ukuran, lebar, dan warna, dan menawarkan lima font yang paling mirip.

"Selesai" memasukkan satu objek vektor ke desain, ditambah satu objek teks untuk tiap baris yang diganti, semuanya dalam satu grup. Objek vektornya bisa dibuka lagi dengan "Edit titik".

## Model data
- `Curve`: satu garis tertutup berisi titik (`at`, gagang `before` dan `after`, `isSmooth`), dalam mm.
- `Drawing`: daftar bentuk, masing-masing satu warna dan satu `Curve`, digambar berurutan dari yang terluar. Huruf putih di kotak biru adalah bentuk putih di atas biru, dan lubang "O" adalah bentuk biru di atas putih. Jadi huruf bisa dihapus tanpa meninggalkan lubang. Hanya kalau warna di dalamnya tidak diikutkan, bentuk itu mendapat `Curve` lain sebagai lubang.
- Dua warna yang bersebelahan: yang di bawah diteruskan sedikit di bawah yang di atas, supaya tidak ada celah. Garis yang tertutup itu tidak ikut dipotong.
- `DesignObject.drawing` menyimpan `Drawing` dan foto lurusnya (JPG, sisi terpanjang 2000 piksel, tanpa data lokasi). Dari situ dibuat `svg` yang sudah ada, sehingga cetak, kaos, lapisan warna, garis tepi, dan unduh SVG memakai jalur yang sama dengan SVG lain.
- Teks mendapat `stretch`: lebar huruf dibanding aslinya. Bawaannya 1, jadi proyek lama tidak berubah.

## Bagian
| Bagian | Isi |
|---|---|
| `core/flatten.ts` | dari 8 titik ke foto yang rata, dan meratakan cahaya di kertas |
| `core/curves.ts` | hasil trace menjadi `Curve` (metode Schneider, sudut dicari dulu), `Curve` menjadi garis potong, haluskan, luruskan, tambah dan hapus titik |
| `core/shapes.ts` | label warna dari `separate` menjadi bentuk bertumpuk |
| `core/letters.ts` | memisahkan huruf dan menilai kemiripan dengan font |
| `web/TraceRoom.tsx` dan langkahnya | ruang kerja, digambar dengan SVG supaya titiknya elemen biasa |

Semua di `core` fungsi murni dengan unit test. Yang berat berjalan di Web Worker.

## Pilihan lain
- **Jiplak saja:** paling cepat, tetapi tulisannya tidak bisa diketik ulang.
- **Foto sebagai latar, lalu dijiplak tangan:** selalu bisa, paling lama. Tetap tersedia lewat "Gambar".
- **Pustaka penyunting vektor (paper.js):** membawa banyak hal yang tidak dipakai, dan tetap perlu tampilannya sendiri.
- **Mengedit titik langsung di bahan:** tercampur dengan putaran, cermin, dan salinan, dan fotonya tidak bisa jadi latar.

## Batasan
- Garis potong hasil `Curve` melewati `buildJob` dan encoder yang sama. HPGL dan golden file tidak berubah.
- Garis potong melenceng dari `Curve` paling jauh 0,02 mm, sama dengan penyederhanaan yang sudah ada.
- Foto dan berkas proyek dari luar diperiksa seperti yang lain. SVG yang dibuat hanya berisi `path` dan warna.
- Semua langkah bisa diurungkan. Teks UI dalam dua bahasa. Titik bisa dipilih dan digeser dengan papan ketik.
- Contoh di tes adalah gambar buatan, bukan foto client.

## Urutan
Tiap tahap bisa dipakai sendiri, dan ditunjukkan dulu sebelum lanjut.
- [x] **Tahap 1, jiplak:** luruskan, warna, garis halus, masuk ke desain.
- [x] **Tahap 2, edit titik:** pilih, titik, haluskan, luruskan garis, gambar (alatnya bernama Pena).
- [x] **Tahap 3, ganti tulisan:** lebar huruf, pencocokan font, ganti jadi teks.

## Belum terbukti
- Foto dengan bayangan tajam di atas warna yang sama, dan foto dengan lebih dari dua warna.
- Foto sangat buram dan tulisan sangat kecil: diperkirakan harus digambar ulang.
- Font pada tulisan yang kecil dan buram: garisnya menebal di foto, jadi font yang lebih tebal bisa berada di urutan pertama.

Sudah terbukti 1 Jan 2027: mencocokkan 540 font di Chrome butuh 5 sampai 10 detik di Mac Apple Silicon.

Sudah terbukti 2 Jan 2027: jiplakan satu warna selebar 16 cm terpotong halus di stiker beralas.
