# Lapisan warna untuk polyflex

Status: disetujui Noval, 28 Des 2026. Bingkai pelurus menjadi pilihan yang bisa dinyalakan.

## Tujuan
Satu lembar polyflex hanya punya satu warna. Desain berwarna harus dipotong satu lapisan per warna, lalu di-press satu per satu. Memecahnya dengan tangan lama dan mudah meleset. App harus melakukannya sendiri: masukkan desain berwarna, dapat satu potongan siap kirim untuk setiap warna.

**Selesai jika:** logo 3 warna dari PNG dan dari SVG terpecah tanpa disunting, tiap lapisan bisa dipotong sendiri, dan setelah di-press tidak ada celah di sambungannya.

**Gagal kalau:** hasilnya terasa tebal di kaos, ada celah kaos di antara warna, atau pengguna harus merapikan garis satu per satu.

**Tidak termasuk:** foto yang halus gradasinya, efek setengah transparan, dan mengubah desain setelah dipecah menjadi objek lepas.

## Keputusan Noval (28 Des 2026)
- Warna diletakkan **bersebelahan**, bukan ditumpuk penuh, supaya tidak tebal.
- Di sambungan tetap ada **tumpukan tipis**, untuk menutup geseran sekitar 1 mm.
- Warna dipisah **dari gambar jadi** (cara A di bawah).
- Noval memakai heat press, dan sering butuh banyak kaos dalam satu kali potong. Potongan tiap warna harus **tersusun otomatis** di bahannya.

## Cara yang dipertimbangkan
- **A. Dari gambar jadi. Dipilih.** Desain digambar menjadi piksel, disederhanakan menjadi beberapa warna, lalu tiap warna di-trace. Satu cara untuk PNG, JPG, SVG, teks, dan bentuk, termasuk yang saling menutupi. Kekurangan: sudut tajam membulat sedikit.
- **B. Dari garis asli SVG dan teks.** Sudutnya setajam aslinya, tetapi gambar tetap butuh cara A, dan SVG dengan gradasi, garis tebal, atau topeng bisa gagal.
- **C. Pisah manual per objek.** Paling cepat dibuat, tetapi tidak otomatis dan tidak bisa memecah satu PNG.

## Yang dilihat pengguna
Di tab Bahan ada bagian baru **Lapisan warna**, muncul saat jenis bahannya Polyflex.

```
Lapisan warna                               (?)
[x] Pecah desain per warna
Jumlah warna   [ 3 ]      Tumpukan [ 1 mm ]
[ ] Bingkai pelurus

Potong dari atas ke bawah, press dengan urutan yang sama:
 (o) 1  [kuning]  10 buah, bahan 21 cm    [naik][turun]
 ( ) 2  [merah]   10 buah, bahan 17 cm    [naik][turun]  sudah dipotong
 ( ) 3  [hitam]   10 buah, bahan 19 cm    [naik][turun]
 --- tidak dipotong (warna kaos) ---
     [putih]                       [potong]
```

1. Nyalakan **Pecah desain per warna**. App menyarankan jumlah warnanya, paling banyak 8.
2. Pilih satu lapisan. Gambar bahan menampilkan desain utuh yang dipudarkan, dan garis potong lapisan itu saja.
3. Pasang polyflex warna itu, lalu **Potong sekarang**. Yang dikirim hanya lapisan yang dipilih.
4. Setelah terkirim, lapisan ditandai sudah dipotong dan app mengingatkan warna berikutnya. App tidak pernah melanjutkan ke lapisan berikutnya sendiri.

Warna yang sama dengan kaos bisa ditandai **tidak dipotong**. Desainnya sendiri tetap bisa diubah, dan lapisannya dihitung ulang. Cermin tetap wajib, dengan peringatan yang sudah ada.

## Aturan pemisahan
- **Yang ikut:** semua objek yang terlihat. Gambar hanya di dalam bentuk yang terbaca, tanpa garis tepinya, jadi latarnya tidak ikut. Teks, bentuk, dan SVG tanpa warna harus diberi warna dulu; app menyebut objek mana.
- **Palet:** diambil dari piksel yang sewarna dengan tetangganya, supaya campuran warna di tepi tidak menjadi lapisan sendiri. Warna yang hampir sama digabung. Piksel tepi ikut warna tetangga yang paling mirip.
- **Bintik** di bawah 1 mm digabung ke warna di sekitarnya.
- **Urutan:** warna terang di bawah, warna gelap di atas, supaya tumpukannya tidak terlihat. Bisa ditukar.
- **Tumpukan:** setiap lapisan diperlebar sejauh tumpukan, tetapi hanya di tempat yang tertutup lapisan di atasnya. Pinggir luar desain dan pinggir yang bertemu warna kaos tidak bergeser. Bawaannya 1 mm, bisa 0 sampai 3 mm.
- Lubang yang lebih sempit dari dua kali tumpukan tertutup dengan sendirinya. Di sana kedua warna bertumpuk penuh.

## Banyak kaos dalam satu potongan
- **Jumlah** berarti jumlah kaos. Setiap lapisan dipotong sebanyak itu.
- Setiap warna disusun sendiri di bahannya, serapat mungkin dan diputar 90 derajat kalau lebih hemat. Lapisan yang kecil hanya memakai sedikit bahan, tidak mengikuti ukuran seluruh desain. Susunannya dihitung ulang saat lapisan, jumlah, atau ukuran bahan berubah, tanpa perlu klik Susun hemat.
- Semua bagian satu warna untuk satu kaos tetap satu kesatuan dengan jarak aslinya, supaya bisa ditempel sekali jalan. Contohnya dua mata tidak dipisah.
- Ukuran bahan bisa diganti di antara dua lapisan, misalnya sisa polyflex yang lebih kecil.
- Kalau tidak semuanya muat di satu lembar, app memotong sebanyak yang muat dan menyebut sisanya, misalnya "Lembar 1 dari 2: 6 dari 10". Lembar berikutnya tetap menunggu tombol Potong sekarang.

## Bingkai pelurus (pilihan, bawaannya mati)
Usulan awal berupa tanda kecil di setiap lapisan dibatalkan, karena tanda dari polyflex ikut menempel di kaos.

Kalau dinyalakan, setiap lapisan mendapat kotak yang sama persis, seukuran seluruh desain ditambah jarak antar-stiker. Gunting plastiknya mengikuti kotak itu, sehingga semua lapisan berukuran sama dan bisa diluruskan dari sudutnya di heat press. Lebih mudah lurus, tetapi boros bahan untuk warna yang kecil, karena itu bawaannya mati. Kotak itu ikut disusun bersama lapisannya.

Tanpa bingkai, lapisan diluruskan dengan mata, dan tumpukan 1 mm menutup selisih kecil.

## Bagian teknis
- `core/separate.ts`, fungsi murni: piksel + jumlah warna menjadi palet dan peta label; lalu label + urutan + tumpukan menjadi `Path[]` per lapisan dalam mm. Memakai `smoothField`, `traceField`, `finishTrace`, dan Clipper2 yang sudah ada. Tidak ada pustaka baru.
- `apps/web/src/layers.ts`: menggambar desain ke kanvas (sisi terpanjang 2400 piksel, seperti trace sekarang) dan memanggil `core`. Pindah ke Web Worker kalau lebih dari 0,3 detik di Mac ini.
- Hasilnya satu `LayoutItem` per lapisan, lalu lewat `buildJob` dan encoder yang sama. UI tidak menyusun HPGL. Lapisan itu disusun dengan `pack` yang sudah ada, memakai lebar bahan dan jumlah kaos. Batas area, kompensasi pisau, dan urutan potong tidak berubah.
- Setelan lapisan (menyala atau tidak, jumlah warna, urutan, warna yang tidak dipotong, tumpukan, bingkai) masuk ke `Content`, jadi ikut undo dan berkas `.jinka`. Proyek lama tetap bisa dibuka. Tanda "sudah dipotong" hanya selama app terbuka, dan hilang kalau desain berubah.
- Tidak bisa bersamaan dengan "Cetak dulu, lalu potong mengikuti cetakan". Kotak weeding dimatikan selama bingkai pelurus menyala, karena garisnya sama.
- Semua teks baru dalam Bahasa Indonesia dan Inggris.
- Kalau fitur ini mati, HPGL harus tetap sama persis. Golden file tidak berubah.

## Ketelitian
Di gambar 10 cm, trace sekarang meleset kurang dari 0,02 mm di tepi dan sekitar 0,04 mm di sudut tajam. Pada desain 30 cm, sudutnya sekitar tiga kali itu. Keduanya jauh di bawah tumpukan 1 mm.

## Tes
- `core`: dua dan tiga warna bersebelahan; tidak ada celah di antara lapisan; tumpukan tepat selebar setelan; pinggir luar tidak bergeser; warna di dalam warna lain; tepi halus tidak menjadi warna baru; bintik; urutan ditukar; warna kaos.
- Browser, dengan mesin tiruan: PNG dan SVG 3 warna terpecah; hanya lapisan yang dipilih yang terkirim; 10 salinan tersusun rapat per warna; sisa yang tidak muat masuk ke lembar berikutnya; bingkai berukuran sama di semua lapisan; simpan lalu buka proyek; kedua bahasa.
- Di mesin, dengan persetujuan Noval untuk setiap pengiriman:
  1. Pulpen dua warna di satu kertas: tumpukan terukur sekitar 1 mm di semua sisi.
  2. Polyflex 2 warna yang kecil, di-press di kain bekas.

## Urutan pengerjaan
1. Pemisahan warna di `core` dan tampilannya.
2. Potong per lapisan, susunan otomatis untuk banyak kaos, bingkai, dan penyimpanan.
3. Dokumentasi, lalu tes di mesin.

## Berubah saat dikerjakan
- Desain utuh dengan lapisan terpilih yang ditonjolkan ada di gambar kecil di panel, bukan di bahan. Di bahan hanya ada lapisan yang dipotong, karena tiap warna disusun sendiri.
- Kalau tidak muat semua, app menulis "Muat 6 di lembar ini. 4 sisanya di lembar berikutnya", tanpa nomor lembar, karena ukuran bahan boleh diganti di tengah jalan.
- Pesan memakai nomor lapisan, misalnya "lapisan 2 (jingga)", karena dua warna bisa bernama sama.
- Objek "Hanya dicetak" tidak ikut dipecah, sesuai namanya: objek itu tidak pernah dipotong.
- Bukaan sempit di bawah 0,5 mm di antara dua tumpukan ditutup.
- Dipisah di Web Worker, dengan 20 piksel per mm.
- Atas permintaan Noval, warna yang akan dipotong dari polyflex yang sama bisa digabung menjadi satu lapisan, dan dipisah lagi.
