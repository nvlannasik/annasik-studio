# Roadmap

Fitur 1-5 dipilih Noval. Pemakaian: cutting teks/logo vinyl, stiker hasil print, dan polyflex.

## Fase 0: fondasi
Repo, lint, test, CI. Port v1 ke `core` dan `transport`.
Selesai jika: output cocok dengan golden file, semua fitur v1 ada, dan tes huruf F lolos di mesin.

## Fase 1: editor
Teks multi-baris (font bawaan, unggahan, dan sistem), banyak objek SVG, geser/ukur/putar di kanvas, snap, grup, layer, undo/redo, simpan/buka proyek, tema gelap.
Selesai jika: nama dengan font script bisa dibuat, di-weld, dan dipotong tanpa software lain.

## Fase 2: gambar jadi garis potong
Trace PNG/JPG berdasarkan transparansi, area gelap, atau selain warna latar. Garis tepi (outline) dengan jarak dalam mm, buang bintik, isi lubang.
Selesai jika: PNG transparan menjadi stiker dengan garis tepi 2 mm yang mulus.

## Fase 3: produksi
Jumlah dan susun hemat bahan (boleh putar 90 derajat), kotak weeding, lanjut di sisa bahan, menghindari bagian lembar yang sudah terpotong (26 Des 2026), preset bahan, estimasi waktu dan panjang bahan.
Polyflex wajib mengingatkan mirror. Angka tekanan/kecepatan preset harus dari hasil tes Noval, jangan mengarang.

Lapisan warna (28 Des 2026): desain berwarna dipecah menjadi satu potongan per warna polyflex, bersebelahan dengan tumpukan 1 mm. Rancangannya di `docs/superpowers/specs/2026-12-28-lapisan-warna-polyflex-design.md`. Belum dites di mesin.

Mockup kaos (28 Des 2026): desain dilihat di kaos dalam ukuran sebenarnya, dengan kaos bawaan atau foto sendiri. Ada juga kaos 3D yang bisa diputar, dan gambar kaosnya memakai potongan yang sama (29 Des 2026). Warna di SVG dan gambar bisa diganti satu per satu (29 Des 2026). Desain bisa ditaruh di depan dan di belakang kaos (29 Des 2026). Kaos 3D punya latar cahaya jendela dan bisa disimpan sebagai video yang berputar (29 Des 2026). Potongan kaosnya bisa slim fit atau oversize (30 Des 2026).

Biaya dan harga jual, serta daftar nama dan nomor (30 Des 2026): lihat ARCHITECTURE.md. Lolos tes otomatis; daftar nama juga berhasil dipotong di mesin (31 Des 2026).

## Fase 4: print and cut tanpa sensor
Cetak lembar A4/A3 skala 100% dengan 3 tanda. Geser pisau ke tiap tanda, catat posisinya, hitung transform affine, lalu potong.
Tolak jika transform tidak wajar (terbalik, skala meleset lebih dari 10%, putaran lebih dari 10 derajat). Butuh langkah geser 0,1 mm.
Selesai jika: selisih garis potong terhadap cetakan di bawah 1 mm.

## Fase 5: Raspberry Pi
Ditahan sejak 25 Des 2026: Noval mau fokus ke app dulu. Jangan mulai sebelum diminta.
Agent di Pi yang tercolok ke mesin, antrean, riwayat, status, kirim dari HP. Akses hanya di jaringan rumah dan wajib login.
Mulai dengan systemd atau Docker di satu Pi. Di k3s, pod harus dikunci ke node yang tercolok USB.
Mulai potong tetap butuh konfirmasi bahwa bahan sudah terpasang.

## Fase 6: bahasa Inggris di app
Selesai 26 Des 2026. Pilihan bahasa ada di kiri bawah, bawaannya tetap Bahasa Indonesia. Semua tombol, petunjuk, dan pesan kesalahan ikut berganti, juga angka yang ditampilkan (0,1 atau 0.1). HPGL-nya sama di kedua bahasa, dan USER_GUIDE.md memakai label Inggris.
Yang tidak ikut: tanda desimal di kolom isian, karena browser yang menentukannya.

## Rencana berikutnya: studio cetak dan sablon
Ide Noval, dicatat 31 Des 2026. Belum dirancang dan belum disetujui untuk dikerjakan; tes mesin yang tersisa didahulukan.
- **Tujuan:** app menjadi editor yang memudahkan pekerjaan cetak dan sablon Noval, bukan hanya pengendali mesin cutting.
- **Printer:** Noval berencana membeli Epson L8050 (A4, 6 warna). Dengan printer itu, tes Fase 4 dengan lembar cetak asli bisa diselesaikan.
- **Nama:** menjadi "Annasik Studio" sejak 1 Jan 2027, atas permintaan Noval. Repo GitHub ikut berganti menjadi `annasik-studio`, dan berkas proyek menjadi `.annasik`; belum ada berkas `.jinka` yang disimpan Noval. Simpanan otomatis dan setelan tetap terbuka (lihat "Nama" di ARCHITECTURE.md).
- **Pemakaian L8050 (dijawab Noval, 31 Des 2026):** cetak stiker, cetak ID card, dan mencoba kertas transfer. Sublimasi dan DTF tidak disebut.
- **Kartu lebih dulu:** ID card dan stiker kartu e-money, dibuat di editor yang ada. Rancangannya di `docs/superpowers/specs/2026-12-31-kartu-design.md`, disetujui 31 Des 2026.
- **Kartu tahap 1, layout dan cetak:** selesai dibuat dan lolos tes otomatis 31 Des 2026. Belum dicetak di printer mana pun.
- **Kartu tahap 2, data per kartu:** tabel, foto per orang, nomor urut, dan QR selesai dibuat dan lolos tes otomatis 1 Jan 2027. Belum dicetak di printer mana pun.
- **Kartu tahap 3, stiker kartu:** kartu disusun di A4 dengan tiga tanda, dibagi per lembar, dicetak atau digambar pulpen, lalu dipotong. Selesai dibuat dan lolos tes otomatis 1 Jan 2027. Satu lembar sudah digambar pulpen lalu dipotong di mesin pada hari yang sama (lihat "Selisih bidik ujung pisau" di HARDWARE.md). Ukuran 0,5 mm lebih kecil dari kartu tampak rapi, dan kartu e-money yang ditempeli masih terbaca (menurut Noval, 2 Jan 2027). Belum dicetak. "Jumlah tiap kartu" ditambahkan di luar rancangan, supaya satu desain bisa memenuhi satu lembar.
- **Kertas transfer:** dua jenis bahan (kain terang dan kain gelap), pemeriksaan arah cermin, dan warna di tampilan Kaos selesai dibuat dan lolos tes otomatis 1 Jan 2027. Rancangannya di `docs/superpowers/specs/2027-01-01-kertas-transfer-design.md`. Belum dicetak, belum dipotong, dan belum ditempel ke kaos.
- **Jiplak dari foto:** foto stiker lama atau gambar tangan menjadi bentuk berwarna yang bisa diubah. Rancangannya di `docs/superpowers/specs/2027-01-01-jiplak-foto-design.md`, disetujui 1 Jan 2027. Tahap 1 (luruskan, warna, garis halus, masuk ke desain) selesai dibuat dan lolos tes otomatis 1 Jan 2027, juga dicoba dengan foto stiker asli dari klien. Tahap 2 (edit titik: pilih, titik, pena, haluskan, luruskan) selesai dibuat dan lolos tes otomatis 1 Jan 2027. Tahap 3 (ganti tulisan: cari font yang mirip, lebar huruf, jadi teks asli) selesai dibuat dan lolos tes otomatis 1 Jan 2027. Di foto stiker asli dari klien, font yang terpilih tampak sama dengan aslinya. Jiplakan satu warna sudah dipotong di mesin 2 Jan 2027, dan garisnya halus (lihat HARDWARE.md). Belum dicetak.

## Utang (ditunda, bukan dibatalkan)
- **Tes dengan printer asli (Fase 4).** Mencatat tanda dan memotong mengikutinya sudah terbukti di mesin pada 25 Des 2026, dengan lembar yang digambar pulpen (lihat HARDWARE.md). Yang belum: lembar dari printer, karena printer Noval bermasalah. Sampai dites, jangan sebut Fase 4 selesai. Yang dibutuhkan: selisih garis potong terhadap cetakan di sisi kiri, kanan, atas, dan bawah dalam mm.
- **Fakta mesin yang belum dicatat.** Lihat "Belum terbukti" di HARDWARE.md. Mesin mengabaikan kecepatan dan tekanan dari app (terbukti 30 Des 2026), dan app sekarang mengatakannya.
- **Bidik tanda dengan laser.** Lolos tes otomatis (30 Des 2026), belum dites di mesin. Tes pertama: ukur jarak laser ke pisau. Arahnya mestinya kanan dan depan. Lalu gambar lembar dengan pulpen, bidik ketiga tandanya, potong, dan ukur selisihnya (target di bawah 1 mm).
- **Lapisan warna polyflex.** Lolos tes otomatis, belum pernah dipotong. Urutan tesnya: dua warna pulpen di satu kertas dengan bingkai pelurus untuk mengukur tumpukannya, lalu polyflex 2 warna yang kecil di kain bekas.
- **Tes potong yang belum dicatat hasilnya.** PNG dengan garis tepi 2 mm (Fase 2), dan polyflex dengan cermin (Fase 3). Semua sudah lolos tes otomatis; yang belum ada hanya catatan hasil di mesin.
