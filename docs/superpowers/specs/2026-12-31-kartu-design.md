# Kartu: ID card dan stiker kartu e-money

Status: disetujui Noval, 31 Des 2026.

## Tujuan
Noval mau mencetak ID card dan menghias kartu e-money polosan dengan Epson L8050. Yang ia minta: layout objeknya mudah diedit, hasilnya siap cetak, dan data yang berbeda di tiap kartu mudah ditambahkan.

**Selesai jika:** satu layout kartu dan tabel berisi 20 orang dengan foto menjadi 20 kartu yang benar tanpa mengedit satu per satu, dan mengubah layout sekali mengubah semuanya. Dari desain yang sama bisa dihasilkan stiker yang dipotong di Jinka.

**Gagal kalau:** kartu harus dirapikan satu per satu, kartu dengan data yang kurang tercetak tanpa pemberitahuan, atau menambah orang berarti mengulang dari awal.

**Tidak termasuk:** barcode garis, menulis chip kartu, mengetik langsung di kanvas, filter foto, data yang tersambung ke Google Sheets, dan ganti nama app. Transfer paper dirancang terpisah.

## Keputusan Noval (31 Des 2026)
- L8050 dipakai untuk stiker, ID card, dan mencoba transfer paper. Printernya belum dibeli.
- Kartu dibuat di **editor yang sudah ada**, tanpa library editor (cara A di bawah).
- Gambaran kanvas kartu, tabel data, dan dua cara cetak (langsung ke kartu, atau stiker) disetujui.

Yang lain di dokumen ini adalah usulan, dan bisa dikoreksi. Usulan yang paling terasa: QR dan nomor urut otomatis ikut dibuat, dan stikernya sedikit lebih kecil dari kartu.

## Cara yang dipertimbangkan
- **A. Mode kartu di editor yang ada. Dipilih.** Yang disimpan satu layout dan satu tabel. Kartu dibuat dari keduanya saat dilihat atau dicetak. Kekurangan: editor sekarang dibuat untuk bahan di mesin cutting, jadi perlu mengenal halaman kartu.
- **B. Memperluas Daftar nama.** Setiap orang menjadi kumpulan objek sendiri. Paling cepat dibuat, tetapi mengubah layout berarti mengulang semuanya.
- **C. Halaman terpisah dengan library editor** (Fabric.js, Konva). Tidak menyentuh bagian mesin, tetapi ada dua editor, dan hurufnya tidak berasal dari bentuk yang sama dengan garis potong.

## Yang dilihat pengguna
```
[Baru v] [Buka] [Simpan]                  [Depan] [Belakang]
┌ Objek ────┐ ┌────────────────────────┐ ┌ Objek | Data | Cetak ┐
│ Logo      │ │  LOGO        ┌──────┐  │ │ Tabel data           │
│ {nama}    │ │  Budi        │ foto │  │ │ nama   jabatan  foto │
│ {jabatan} │ │  Kasir       └──────┘  │ │ Budi   Kasir    ok   │
│ Foto      │ │  [QR]                  │ │ Siti   Admin    ?    │
│ QR        │ └────────────────────────┘ │ [Tempel] [Foto...]   │
└───────────┘     < Kartu 1 dari 2 >     └──────────────────────┘
```

1. **Baru** menawarkan **Desain** (seperti sekarang) atau **Kartu**. Layar kosong juga punya tombol **Buat kartu**.
2. Kartu baru berukuran 85,6 x 54 mm, rebah, sudut membulat 3 mm, satu sisi. Tegak, sisi belakang, dan ukuran lain bisa dipilih.
3. Kanvas hanya menampilkan kartunya: tepi kartu, garis aman 3 mm di dalam tepi, dan lebihan warna 2 mm di luarnya. Penggaris mesin, awal potong, dan klip tidak tampil.
4. Tab kanan menjadi **Objek**, **Data**, dan **Cetak**. Tampilan 3D mesin dan kaos tidak ada di proyek kartu. Tab **Mesin** muncul saat hasil cetaknya stiker.
5. Snap ke tepi, tengah, dan garis aman. Undo mencakup layout dan data.

## Aturan layout
- Objek yang ada tetap dipakai: teks, bentuk, dan SVG. Teks dan bentuk baru di kartu langsung berwarna, supaya tidak ada yang lupa tercetak. Pilihan yang hanya untuk memotong tidak ditampilkan.
- **Gambar tidak di-trace di proyek kartu.** Foto dengan latar ramai sekarang bisa ditolak oleh trace, padahal di kartu gambar hanya dicetak. Semua PNG dan JPG masuk sebagai **bingkai**: kotak, kotak bersudut bulat, atau oval. Gambar mengisi bingkai tanpa menjadi gepeng, dan bisa digeser serta diperbesar di dalamnya. Transparansi PNG tetap.
- Tombol **Penuhi kartu** membuat bingkai seukuran kartu ditambah lebihan warna, lalu menaruhnya paling belakang.
- Setiap objek ada di depan atau di belakang. Mengganti sisi hanya mengganti yang terlihat dan yang bisa dipilih.

## Data
- `{nama kolom}` di dalam teks diganti dengan isi kolom itu. Satu teks boleh berisi beberapa kolom, misalnya `{jabatan} - {cabang}`. Kolom yang belum ada di tabel dibuat sendiri. Di panel teks ada tombol untuk menyisipkan kolom.
- `{no}` adalah nomor urut otomatis. Angka awal dan jumlah digitnya bisa diatur, misalnya mulai 1 dengan 3 digit menjadi 001. Nomornya mengikuti urutan baris.
- **QR** adalah objek baru. Isinya teks yang juga boleh memakai kolom, misalnya `{nip}`.
- Satu bingkai atau lebih bisa ditandai **Foto dari data** dan dihubungkan ke satu kolom foto. Letak wajah bisa digeser per orang tanpa mengubah layout.
- Tabel diisi dengan mengetik, menempel dari Excel atau Google Sheets, atau membuka CSV. Kalau baris pertama berisi nama kolom, baris itu dipakai sebagai judul.
- Foto dipilih banyak sekaligus. App mencocokkan nama file dengan isi kolom foto, atau dengan kolom `nama` kalau kolom foto kosong. Huruf besar, spasi tepi, dan akhiran file diabaikan. Yang tidak cocok atau cocok ke lebih dari satu orang disebut, dan bisa dipasangkan dengan tangan.
- **Tepi teks tetap** saat isinya berganti: tepi kiri untuk rata kiri, tengah untuk rata tengah, dan tepi kanan untuk rata kanan. Garis dasarnya juga tetap.
- Teks dengan kolom punya **lebar maksimal**, bawaannya sampai garis aman. Yang lebih panjang mengecil sendiri, tidak pernah membesar, dan paling kecil 60% dari ukuran di layout. Kalau masih terlalu panjang, kartu itu ditandai.
- Tanpa kolom, proyek berisi satu kartu dan bisa dicetak beberapa kali.
- Paling banyak 200 baris, sama dengan Daftar nama sekarang.
- Kartu yang datanya kurang, fotonya tidak ada, teksnya tidak muat, atau hurufnya tidak ada di font disebut sebelum mencetak: "3 kartu perlu diperiksa: Siti (foto), ...". Klik untuk membuka kartunya. App memperingatkan, tidak memblokir.

## Cetak langsung ke kartu
- Satu kartu menjadi satu halaman berukuran kartu, lewat dialog cetak browser seperti `PrintSheet` sekarang. Dialog yang sama bisa menyimpan PDF, sebagai jalan lain kalau kartu harus dicetak dari app Epson.
- Pilihan: sisi depan atau belakang, dan kartu yang mana (yang terlihat, semua, atau dari nomor sampai nomor). Depan dan belakang dicetak terpisah, karena kartunya dibalik dengan tangan.
- **Putar 90 derajat** untuk kartu rebah, karena Epson menulis ukuran kartunya 54 x 86 mm. Bawaannya mengikuti hasil tes di printer.
- **Geser cetakan**: kiri-kanan dan atas-bawah, paling jauh 5 mm, per 0,1 mm. Baki printer dan kartu tidak pernah tepat sama, jadi ini harus bisa disetel. Disimpan di setelan, bukan di proyek.
- **Kartu uji**: garis tepi dan garis per 1 mm, untuk membaca berapa geserannya dengan kertas biasa dulu.

## Stiker kartu
Untuk kartu yang permukaannya tidak bisa menerima tinta inkjet, misalnya kartu e-money biasa.

- Semua kartu disusun di lembar A4 dengan 3 tanda, lalu dicetak dan dipotong dengan alur Fase 4 yang sudah ada. Depan dan belakang menjadi stiker sendiri-sendiri.
- Stikernya lebih kecil dari kartu, bawaannya 0,5 mm di tiap sisi, supaya tidak menonjol di tepi. Bisa diatur 0 sampai 2 mm. Sudutnya ikut mengecil.
- Gambar melewati garis potong sejauh lebihan warna, bawaannya 1 mm, dan jarak antarstiker paling sedikit dua kali itu. Tidak ada yang menutupi tanda atau masuk ke 1,5 cm terakhir lembaran.
- Kalau tidak muat di satu lembar, app membaginya: "Lembar 1 dari 3: kartu 1 sampai 8". Setiap lembar dicetak, dicatat tandanya, dan dipotong sendiri. App tidak pernah melanjutkan ke lembar berikutnya sendiri, dan catatan tanda lembar sebelumnya dihapus.
- Yang dipotong hanya tepi stiker. Isi kartu tidak pernah menjadi garis potong.
- App mengingatkan: stiker menambah tebal, jadi cocok untuk ditempelkan ke pembaca kartu, tidak untuk mesin yang menelan kartu. Nomor kartu jangan tertutup.

## Bagian teknis
- `Content` mendapat `card`, yang kosong di proyek biasa: ukuran, sudut, sisi, kolom, baris, foto, dan setelan nomor. Dengan begitu undo, simpan otomatis, dan berkas proyek ikut.
- Tiap objek menyimpan sisinya sendiri. `onBack` yang ada adalah milik kaos dan tidak dipakai untuk ini.
- Objek kartu memakai koordinat objek yang sekarang, dengan nol di pojok lebihan warna, supaya posisinya tidak pernah negatif. Tengah kartu tetap tengah halaman.
- Fungsi murni di `core`: mengganti kolom di teks, membaca tabel dan CSV (termasuk sel bertanda kutip), mencocokkan foto, mengecilkan teks, menyusun stiker, dan membuat garis tepinya.
- Satu fungsi membuat objek jadi untuk satu baris data. Editor, cetak, dan stiker memakai fungsi yang sama, jadi yang terlihat sama dengan yang dicetak.
- Kanvas kartu memakai `useObjectCanvas`. Gagang ukur dan putar di `Preview` dipakai bersama, tidak disalin. `App.tsx` sudah 1689 baris, jadi mode kartu ditulis di berkasnya sendiri.
- Garis potong stiker lewat `buildJob` dan encoder yang sama. UI tidak menyusun HPGL, dan golden file tidak berubah.
- Berkas proyek kartu memakai `version` 2, supaya app versi lama menolaknya dan tidak membukanya tanpa kartu. Proyek biasa tetap versi 1, dan semua proyek lama tetap terbuka. Isi berkas kartu diperiksa seketat proyek biasa.
- Foto dikecilkan saat dimuat, sisi terpanjang 1000 piksel, dan disimpan ulang sehingga data lokasi di dalamnya hilang. Itu sekitar 600 titik per inci untuk foto setinggi 4 cm. PNG transparan tetap PNG. Gambar yang bukan foto data memakai batas 2400 piksel yang sudah ada.
- Mengedit dengan 200 foto harus tetap lancar. Simpan otomatis sekarang menulis seluruh proyek setiap 0,3 detik setelah perubahan, jadi ukur dulu, dan simpan foto terpisah kalau terasa.
- Pembuat QR memakai library kecil berlisensi bebas (MIT atau setara) tanpa jaringan. Pilihannya diserahkan ke pembuat, setelah lisensi dan pemeliharaannya dicek. QR selalu punya tepi kosong selebar 4 modul, dan app memperingatkan kalau satu modul lebih kecil dari 0,4 mm.
- Data orang tidak pernah keluar dari browser, selain lewat berkas proyek yang disimpan sendiri. Repo ini publik, jadi contoh dan tes memakai nama dan gambar buatan.
- Semua teks baru dalam Bahasa Indonesia dan Inggris. `USER_GUIDE.md` dan `ARCHITECTURE.md` diperbarui di setiap tahap.

## Belum terbukti
Printernya belum dibeli. Dari panduan Epson L8050 (NPD7047-04 EN, PDF dari Noval, dibaca 1 Jan 2027):

- Kartu PVC 54 x 86 mm setebal 0,76 mm (hal. 32 dan 33). Bakinya punya dua slot bersebelahan, dan kedua kartu berdiri tegak. Kartu dipasang di slot 1, slot 2, atau keduanya, "according to the print data" (hal. 34).
- Dari program lain: Paper Source "Disc/ID Card Tray", Paper Type "PVC ID Card (Borders)" atau "PVC ID Card (Borderless)" (hal. 55). Dengan Borders ada tepi kosong 3 mm di semua sisi (hal. 152). Borderless bisa mengotori baki (hal. 33).
- Baki baru dimasukkan setelah data dikirim dan lampunya menyala, dan harus dikeluarkan setelah selesai. Kalau tertinggal, baki bisa menabrak kepala cetak (hal. 33 sampai 36).
- Kartu dikeringkan paling sedikit 24 jam (hal. 33).
- Di Mac, menu Print Settings hanya ada kalau driver Epson terpasang benar (hal. 140).
- Kertas A4: tepi kosong 3 mm, dan mutunya bisa turun di sekitar 4 cm pertama dan terakhir (hal. 151). Tanda cetak app mulai 5 mm dari tepi, jadi muat, tetapi semuanya ada di daerah itu.
- Kertas stiker tidak ada di daftar kertas yang didukung, dan "papers that have stickers" termasuk yang dilarang (hal. 145). Kertas transfer Epson Iron-On Cool Peel didukung, satu lembar sekali muat, dengan jenis Plain paper (hal. 26 dan 144).

Panduan itu tidak menyebut ukuran kertas yang dipilih untuk dua kartu, cara dua halaman dibagi ke dua slot, maupun ukuran bakinya.

- Apakah Chrome di Mac bisa memilih ukuran kartu dan baki lewat dialog cetak, dan ke arah mana kartunya. Kalau tidak, jalannya lewat PDF.
- Apakah dua halaman seukuran kartu mengisi slot 1 dan 2 dalam satu kali masuk, dan apakah halaman berikutnya meminta baki diisi lagi. Kalau driver meminta satu halaman berisi dua kartu, app butuh susunan "2 kartu per baki" dengan ukuran baki yang diukur dulu.
- Apakah kertas stiker A4 masuk dengan lancar.
- Apakah kartu e-money yang dibeli Noval menerima tinta inkjet.
- Terbukti 2 Jan 2027, menurut Noval: stiker 0,5 mm lebih kecil rapi di kartu, dan kartunya masih terbaca setelah ditempeli. Stikernya belum dari printer.

## Tes
- `core`: kolom diganti, juga yang kosong dan yang tidak dikenal; CSV dengan koma dan baris baru di dalam sel; pencocokan foto; nomor urut; teks mengecil dengan tepi yang tetap; susunan stiker tidak menyentuh tanda, tidak bertumpuk, dan tidak keluar lembar.
- Browser, dengan mesin tiruan: membuat kartu dua sisi; menempel 20 baris; mengubah layout mengubah semua kartu; foto dengan latar ramai bisa dimasukkan; jumlah dan ukuran halaman di PDF benar; kode QR di hasil cetak terbaca kembali; dua lembar stiker dipotong terpisah; simpan, buka, dan undo; proyek lama; kedua bahasa.
- Yang bisa dilakukan Noval sebelum printer datang: menyimpan PDF dan memeriksa ukurannya. Lembar stikernya juga bisa digambar dengan pulpen, dengan persetujuan untuk setiap pengiriman ke mesin.
- Setelah printer datang: kartu uji di kertas biasa, satu kartu PVC, lalu satu lembar stiker. Lembar stiker itu sekaligus menyelesaikan tes Fase 4 yang tertunda.

## Urutan pengerjaan
Tiap tahap bisa dipakai sendiri, dan ditunjukkan ke Noval sebelum lanjut.

1. **Layout dan cetak.** Proyek kartu, dua sisi, bingkai gambar, simpan dan buka, cetak satu kartu, geser cetakan, dan kartu uji.
2. **Data.** Tabel, kolom di teks, foto, nomor urut, QR, pemeriksaan sebelum cetak, dan cetak banyak kartu.
3. **Stiker kartu.** Susunan di A4, tanda, pembagian lembar, dan potong di Jinka.
