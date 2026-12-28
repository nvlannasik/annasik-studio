# Lapisan warna untuk polyflex

Status: menunggu persetujuan Noval. Belum ada kode yang dibuat.

## Tujuan
Satu lembar polyflex hanya punya satu warna. Desain berwarna harus dipotong satu lapisan per warna, lalu disetrika satu per satu. Memecahnya dengan tangan lama dan mudah meleset. App harus melakukannya sendiri: masukkan desain berwarna, dapat satu potongan siap kirim untuk setiap warna.

**Selesai jika:** logo 3 warna dari PNG dan dari SVG terpecah tanpa disunting, tiap lapisan bisa dipotong sendiri, dan setelah disetrika tidak ada celah di sambungannya.

**Gagal kalau:** hasilnya terasa tebal di kaos, ada celah kaos di antara warna, atau pengguna harus merapikan garis satu per satu.

**Tidak termasuk:** foto yang halus gradasinya, efek setengah transparan, dan mengubah desain setelah dipecah menjadi objek lepas.

## Keputusan Noval (28 Des 2026)
- Warna diletakkan **bersebelahan**, bukan ditumpuk penuh, supaya tidak tebal.
- Di sambungan tetap ada **tumpukan tipis**, untuk menutup geseran sekitar 1 mm.
- Warna dipisah **dari gambar jadi** (cara A di bawah).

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
[x] Bingkai pelurus

Potong dari atas ke bawah, setrika dengan urutan yang sama:
 (o) 1  [kuning]  12,4 x 8,0 cm    [naik][turun]
 ( ) 2  [merah]    9,1 x 7,2 cm    [naik][turun]  sudah dipotong
 ( ) 3  [hitam]   10,0 x 7,9 cm    [naik][turun]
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

## Bingkai pelurus
Usulan awal saya adalah tanda kecil di setiap lapisan. Itu diganti, karena tanda dari polyflex ikut menempel di kaos.

Sebagai gantinya, setiap lapisan mendapat kotak yang sama persis di sekeliling desain, sejauh jarak antar-stiker. Gunting plastiknya mengikuti kotak itu, sehingga semua lapisan berukuran sama. Beri tanda dua sisi lembar pertama di kaos dengan selotip tahan panas, lalu tempelkan sudut lembar berikutnya ke sana.

Tanpa bingkai, tiap lapisan digeser ke awal potong supaya hemat bahan. Pelurusannya lalu dengan mata.

## Bagian teknis
- `core/separate.ts`, fungsi murni: piksel + jumlah warna menjadi palet dan peta label; lalu label + urutan + tumpukan menjadi `Path[]` per lapisan dalam mm. Memakai `smoothField`, `traceField`, `finishTrace`, dan Clipper2 yang sudah ada. Tidak ada pustaka baru.
- `apps/web/src/layers.ts`: menggambar desain ke kanvas (sisi terpanjang 2400 piksel, seperti trace sekarang) dan memanggil `core`. Pindah ke Web Worker kalau lebih dari 0,3 detik di Mac ini.
- Hasilnya satu `LayoutItem` per lapisan, lalu lewat `buildJob` dan encoder yang sama. UI tidak menyusun HPGL. Batas area, kompensasi pisau, salinan, dan urutan potong tidak berubah.
- Setelan lapisan (menyala atau tidak, jumlah warna, urutan, warna yang tidak dipotong, tumpukan, bingkai) masuk ke `Content`, jadi ikut undo dan berkas `.jinka`. Proyek lama tetap bisa dibuka. Tanda "sudah dipotong" hanya selama app terbuka, dan hilang kalau desain berubah.
- Tidak bisa bersamaan dengan "Cetak dulu, lalu potong mengikuti cetakan". Kotak weeding dimatikan selama bingkai pelurus menyala, karena garisnya sama.
- Semua teks baru dalam Bahasa Indonesia dan Inggris.
- Kalau fitur ini mati, HPGL harus tetap sama persis. Golden file tidak berubah.

## Ketelitian
Di gambar 10 cm, trace sekarang meleset kurang dari 0,02 mm di tepi dan sekitar 0,04 mm di sudut tajam. Pada desain 30 cm, sudutnya sekitar tiga kali itu. Keduanya jauh di bawah tumpukan 1 mm.

## Tes
- `core`: dua dan tiga warna bersebelahan; tidak ada celah di antara lapisan; tumpukan tepat selebar setelan; pinggir luar tidak bergeser; warna di dalam warna lain; tepi halus tidak menjadi warna baru; bintik; urutan ditukar; warna kaos.
- Browser, dengan mesin tiruan: PNG dan SVG 3 warna terpecah; hanya lapisan yang dipilih yang terkirim; bingkai di tempat yang sama di semua lapisan; simpan lalu buka proyek; kedua bahasa.
- Di mesin, dengan persetujuan Noval untuk setiap pengiriman:
  1. Pulpen dua warna di satu kertas: tumpukan terukur sekitar 1 mm di semua sisi.
  2. Polyflex 2 warna yang kecil, disetrika di kain bekas.

## Urutan pengerjaan
1. Pemisahan warna di `core` dan tampilannya.
2. Potong per lapisan, bingkai, dan penyimpanan.
3. Dokumentasi, lalu tes di mesin.
