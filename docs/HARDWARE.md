# Mesin: Jinka Pro Series 721

Pelat belakang: "Cutting Plotter", Type 721, 85-264 V, 1 A. Stiker di mesin: **Jinka XL721E** (dibaca Noval, 30 Des 2026). Panel: Reset, Offline/Pause, Setup, Test, Origin, MOVE, F+/F-, V+/V-.

## Terbukti di mesin ini (24 Des 2026)
- macOS (Apple Silicon) melihatnya sebagai `STM32 USB DEVICE`, VID `0x0483` (1155), PID `0x5750` (22352). Tidak ada `/dev/cu.*`: ini BUKAN port serial. Driver CH340 tidak relevan.
- Terhubung dan menerima perintah dari browser di Mac lewat v1 (jalur bawaannya WebUSB, bahasa bawaannya HPGL).
- Tes huruf F berhasil menurut Noval.
- Jinka Studio (versi baru, Fase 0) memotong desain SVG lewat WebUSB, dan hasilnya sesuai menurut Noval. Angka ukurannya belum dicatat.
- Geser pisau dari web berhasil dan arahnya sesuai tampak depan mesin:
  - Panah kiri menambah HPGL **Y** (kepala bergerak melintang, nol di kanan).
  - Panah atas menambah HPGL **X** (arah gulungan bahan).
- **39,474 unit/mm.** Tes kotak 15 cm dengan 40 unit/mm (bawaan v1) terukur 15,2 cm, jadi 1,3% terlalu besar. Setelah kalibrasi, kotak kedua terukur pas 15 cm menurut Noval. Mesin 721 lain dilaporkan 39,45 (1002 dpi). Bawaan app sekarang 39,474; golden file tetap memakai 40.
- **Ukurannya sama di kedua arah.** Kotak 15 cm yang digambar pulpen terukur 15 cm di kiri-kanan dan 15 cm searah gulungan (diukur Noval, 31 Des 2026). Jadi beda X scale dan Y scale di panel tidak perlu dikoreksi, dan 39,474 berlaku untuk keduanya.
- Kotak itu dipotong dengan setelan app: offset pisau 0,25 mm, overcut 1 mm, kecepatan 100 mm/s, tekanan 80 gram.
- Kertas A4 polos tanpa alas nyangkut saat dipotong dengan pisau. Itu wajar: pakai stiker beralas, cutting mat, atau pulpen untuk tes.

### Potong mengikuti tanda (25 Des 2026)
- Lembar digambar mesin dengan pulpen ("Gambar dengan pulpen"), dilepas, dipasang lagi, ketiga tandanya dicatat, lalu dipotong dengan pisau. Menurut Noval, hasilnya sesuai dengan perhitungan (target di bawah 1 mm). Angka selisih dan kemiringan lembarnya tidak dicatat.
- Pulpen bisa dipasang di tempat pisau dan menggambar dari app.
- Lembar yang tidak dipindah: digambar pulpen, pulpen diganti pisau, lalu dipotong setelah letaknya dicatat ulang ("Lembar tidak dipindah"). Menurut Noval hasilnya presisi (dicatat 26 Des 2026). Angka selisihnya tidak dicatat.

### Selisih bidik ujung pisau (1 dan 2 Jan 2027)
Lembar digambar pulpen, lalu dipotong pisau. Selisihnya diukur dari foto Noval, jadi ketelitiannya sekitar 0,1 mm.
- **Lembar pertama bergeser 1 sampai 1,4 mm ke kanan**, di kesembilan stiker kartu, dengan satu tanda saja ("Lembar tidak dipindah"). Di arah gulungan selisihnya hampir 0. Dugaannya: ujung pisau menggantung di atas bahan, jadi letak yang tampak tergantung arah mata. Selisih itu tidak selalu ada (lihat lembar ketiga).
- **Tiga tanda tidak menghilangkan selisih ini**, karena ketiganya meleset sama jauh. Ukuran dan kemiringannya tetap terbaca benar.
- App bisa mengukurnya tanpa laser: "Potong tanda + kecil", geser sampai ujung pisau tampak tepat di tengahnya, lalu "Simpan letak laser". Alat yang terpasang harus pisau. Saat diukur dengan pulpen, koreksinya berlebihan: lembar uji berikutnya meleset 0,6 sampai 0,85 mm ke kiri dan 0,2 mm ke depan.
- **Lembar ketiga pas tanpa koreksi (2 Jan 2027).** Angka yang tersimpan 0 cm. Ujung pisau dibidik ke tanda 1, lalu "Potong tanda + kecil" tepat di tempat itu: sayatannya menimpa tanda pulpen. Setelah ketiga tanda dicatat (ukuran 100%, miring 0°), garis potong pas dengan garis pulpen menurut Noval, dinilai dengan mata. Jadi bidikan yang tepat tidak butuh koreksi.
- **Cara memeriksa bidikan tanpa menebak:** bidik tanda +, lalu "Potong tanda + kecil". Jarak sayatan ke tanda + adalah selisihnya. Sejak 2 Jan 2027 tanda itu dipotong tepat di posisi pisau. Waktu dites, tanda itu masih dipotong 1 cm dari awal potong, jadi pisaunya digeser dulu. Cara yang baru belum dites di mesin.
- Di dua lembar pertama, kotaknya tidak miring dan ukurannya sama dengan gambar pulpen, dari pojok ke pojok A4.

### Jiplakan dan urutan potong (dites Noval di stiker beralas, 2 Jan 2027)
- **Garis hasil jiplakan halus di bahan.** Gambar contoh selebar 16 cm (cangkir dan tulisan) dijiplak dari foto buatan, digambar pulpen, lalu dipotong pisau. Lengkungan dan hurufnya halus menurut Noval.
- **Bentuk yang sama besar dipotong menurut urutan objeknya.** Sembilan kotak 4 x 2,5 cm dipotong baris demi baris. Sebelum 2 Jan 2027 urutannya acak, karena luasnya berbeda sangat kecil akibat pembulatan.
- Kotaknya terukur 4 x 2,5 cm.
- **Stiker di kartu e-money rapi dan kartunya masih terbaca** menurut Noval. Stikernya 53 x 84,6 mm, yaitu 0,5 mm lebih kecil dari kartu di tiap sisi. Stikernya polos, belum dari printer.

### Batal dari app (26 Des 2026)
- Pisau terangkat setelah batal dari app, menurut Noval.
- Setelah Batalkan ditekan, mesin berhenti dalam sekitar 3 sampai 5 detik menurut Noval. App membatasi data yang dikirim lebih dulu ke sekitar 3 detik gerakan. Satu garis yang sangat panjang bisa membuatnya lebih lama; itu belum dites.

### Kecepatan dan tekanan (29 dan 30 Des 2026)
- Angka di panel menurut Noval: kecepatan 57 mm/s, tekanan 85 gram.
- **Mesin mengabaikan kecepatan dari app.** Satu sisi lurus 15 cm selesai dalam 1,5 detik dengan `VS20` dan 1,4 detik dengan `VS2` (diukur Noval dengan stopwatch). Kalau `VS` dipakai, waktunya mestinya jauh berbeda. Kecepatan diatur dari panel.
- **Mesin mengabaikan tekanan dari app.** Tes huruf F dengan 30 dan 80 gram dari app, panel tetap 85 gram, memberi potongan yang sama menurut Noval (30 Des 2026, dinilai dengan mata). Tekanan diatur dari panel.
- **Perintah kecepatan DMPL `V` juga diabaikan.** Garis bolak-balik (sekitar 30 cm) selesai dalam 3,6 detik dengan `V5` dan 3,4 detik dengan `V20`, panel seharusnya di 57 (diukur Noval dengan pulpen, 31 Des 2026). Selisihnya sekecil ketelitian stopwatch. Jadi kecepatan hanya bisa diatur dari panel, dalam HPGL maupun DMPL. Tesnya sudah dihapus dari app (ada di commit `6a672e3`).
- **Mesin mengenal DMPL.** Tes di atas dikirim dalam DMPL dan selesai digambar (31 Des 2026). Ukuran dan potongan dalam DMPL belum diperiksa; app tetap memakai HPGL.
- **Angka kecepatan di panel memang mengatur kecepatan, tetapi tidak sebanding.** Dengan panel 20 mm/s, satu sisi 15 cm selesai dalam 6 detik, yaitu sekitar 25 mm/s (diukur Noval dengan pulpen, 31 Des 2026). Dengan panel 57, sekitar 100 mm/s. App mencatat keduanya terpisah: angka di panel, dan waktu satu sisi 15 cm (1,5 detik untuk panel 57, 6 detik untuk panel 20). Kalau waktunya diisi terlalu singkat, app mengirim terlalu jauh di depan dan Batalkan jadi lebih lambat. Angka lain belum diukur.
- Kecepatan sebenarnya rata-rata sekitar 100 mm/s, padahal panel menunjukkan 57.

### Potong 2 kali (dites Noval dengan huruf F di stiker beralas, 31 Des 2026)
- **Memotong dua kali membantu bahan yang belum tembus.** Dengan 40 gram, satu kali tidak tembus dan dua kali tembus. Alasnya aman.
- Dengan 50 gram, satu kali sudah tembus, dan dua kali tetap tidak melukai alas.
- Jadi stiker ini tembus mulai antara 40 dan 50 gram, jauh di bawah 87 gram yang biasa dipakai. Angkanya bergantung pada bahan, panjang mata pisau, dan ketajamannya.

### Teks dan daftar nama (dites Noval di stiker yang sama, 31 Des 2026)
- 55 gram, sekali potong, cukup untuk stiker ini.
- Teks font sambung yang digabung terangkat utuh satu bagian.
- Nama dari "Daftar nama" semuanya terpotong lengkap.

### Tombol Reset (dites Noval, 30 Des 2026)
- **Reset tidak mengubah kecepatan dan tekanan.** Sebelum dan sesudahnya 58 mm/s dan 88 gram. Ini berbeda dari buku 721 lama.
- **Reset membawa kepala ke ujung kanan.** Dari sekitar angka 30 di penggaris, dengan Origin ditekan di sana, kepala pindah ke sekitar angka 10. Itu titik nol paling kanan (9,5 cm).
- **Reset menghapus Origin.** Origin ditekan di 30, lalu Reset, lalu app dihubungkan: "Ke nol" (`IN;PU0,0;`) membiarkan kepala di 10. Setelah itu geser 5 cm dari app membawanya ke 15, dan "Ke nol" kembali ke 10, jadi perintahnya memang sampai (31 Des 2026). Belum dipisahkan apakah yang menghapusnya Reset atau `IN;`; untuk pemakaian lewat app hasilnya sama. Awal potong harus diatur lagi setelah Reset.

### Layar panel mulai rusak (30 Des 2026)
- Menurut Noval, layarnya sudah buyar, angkanya sulit dibaca, dan mungkin nanti mati. Karena kecepatan dan tekanan hanya bisa diatur di panel, jangan membuat alur yang mengharuskan layar terbaca.
- Foto Noval: tulisannya masih utuh, tetapi kolom yang berisi huruf ikut menyala dari atas sampai bawah. Itu mirip gejala tegangan kontras yang salah, bukan titik yang mati. Belum dibuktikan. Layarnya tampak seperti LCD grafis, mungkin 128 x 32 titik; kode modulnya belum dilihat.
- **Satu tekan F+/F- mengubah 1 gram, satu tekan V+/V- mengubah 1 mm/s. Angka terendahnya 20 gram dan 20 mm/s** (dites Noval, 30 Des 2026: dari terendah, 67 tekan ke 87 gram dan 37 tekan ke 57 mm/s).
- Jadi tanpa layar, di tampilan biasa: tekan F- atau V- sampai pasti mentok, lalu tekan F+ atau V+ sebanyak angka yang diinginkan dikurangi 20.
- **Kecepatan dan tekanan tetap tersimpan setelah mesin dimatikan; laser tidak** (dites Noval, 31 Des 2026, dengan 58 mm/s dan 88 gram). Laser harus dinyalakan lagi dari menu Setup setiap kali mesin dinyalakan, jadi itu butuh layar yang terbaca atau hitungan tekanan tombol Setup.
- Jangan masuk menu Setup tanpa bisa membaca layar: V+/V- di menu yang salah bisa mengubah X scale atau Y scale.

### Menu Setup (dibaca Noval, 30 Des 2026)
- Isinya: bahasa, X scale 10096 dan Y scale 10025, Virtual COM N, Printer Y, SD file (No SD), Laser. Tidak ada pilihan untuk menerima kecepatan atau tekanan dari komputer.
- **Jangan ubah X scale dan Y scale.** Kalibrasi 39,474 unit/mm diukur dengan angka itu. Kalau berubah, ukuran potong ikut berubah dan perlu dikalibrasi ulang.
- Jangan ubah Virtual COM dan Printer. Mode Printer cocok dengan antarmuka kelas printer yang dipakai app.
- Urutan menunya sama dengan di buku panduan VEVOR (lihat Rujukan). Di sana X scale dan Y scale bawaannya 10000, dan menu Laser berisi jarak X dan Y, diatur dengan V+/V- dan F+/F-.

### Laser (foto Noval, 30 Des 2026)
- Ada laser titik merah di dudukan pisau, di sebelah kanan pisau dilihat dari depan. Titiknya jatuh sedikit di depan dan di kanan pisau.
- Di menu Laser, V+ menyalakan dan V- mematikannya. Laser tetap menyala setelah keluar dari menu, dan saat kepala bergerak waktu tombol Test ditekan (dites Noval).

### Buku seri 360 sampai 1351, termasuk 721 (dari Noval, 30 Des 2026)
Dari wiki London Hackspace (lihat Rujukan). Ini 721 generasi lama: CPU 8-bit, USB lewat CH341 sebagai port COM, layar 8 x 2 huruf, tanpa menu Laser dan X/Y scale. Mesin ini berbeda (STM32, kelas printer), jadi isinya petunjuk, bukan bukti:
- Resolusi mekanis 0,0254 mm per langkah, yaitu 39,37 langkah per mm. Hasil kalibrasi di mesin ini 39,474, selisihnya 0,26% atau 0,4 mm di 15 cm.
- Rentangnya 50 sampai 800 mm/s dan 50 sampai 500 gram. Tidak ada keterangan bahwa komputer bisa mengatur keduanya; caranya V+/V- dan F+/F-, satu tingkat per tekan.
- Reset membatalkan pekerjaan, mengosongkan buffer, dan mengembalikan setelan bawaan (di buku itu 350 mm/s dan 100 gram). Titik Origin yang sudah diatur tetap dipakai setelah Reset. Di mesin ini kecepatan dan tekanannya ternyata tetap; Origin hilang.
- Offline/Pause menghentikan mesin dan mengangkat pisau, lalu layar menampilkan letak pisau (X dan Y).
- Tombol Test juga bertuliskan "E.M. Stop" (berhenti darurat).
- Offline, Setup, lalu Origin memotong ulang data terakhir. Jangan menekan urutan itu tanpa sengaja.
- Buffer 1 sampai 4 MB. Kalau mesin ini juga begitu, seluruh pekerjaan muat di dalamnya, sehingga pembatasan pengiriman di app memang diperlukan supaya Batalkan bekerja.
- Bahasa perintahnya DMPL dan HPGL.
- Roda penjepit 10 sampai 50 mm dari tepi bahan, di luar gambar, dan tidak di sambungan roller.
- Mata pisau keluar sekitar 0,5 mm atau kurang, dua pertiga tebal bahan. Huruf terkecil sekitar 5 mm; untuk huruf kecil pakai kecepatan dan tekanan terendah.
- Matikan mesin sebelum memasang atau melepas kabel data.

### Buku Jinka XL Pro 2 (dari Noval, 30 Des 2026)
Bukan buku mesin ini, tetapi tombol panel dan urutan menunya sama. Isinya petunjuk, bukan bukti:
- Menu Laser: V+ menyalakan "sensor contour cut", V- mematikannya.
- Berkas PLT bisa dipotong langsung dari flashdisk (di mesin ini menunya bernama SD file): pilih dengan V+/V-, lalu tekan Origin.
- X scale dan Y scale tidak disarankan untuk diubah. Virtual COM harus N dan Printer harus Y.
- Kecepatan dan tekanan diatur dengan tombol panel. Untuk pisau 60 derajat: offset 0,23 mm dan overcut 0,5 mm. Pisau keluar sekitar 0,5 mm.
- Roda penjepit 3 sampai 5 cm dari tepi bahan, dan tidak di sambungan dua roller.

### Buku Jinka XL Pro V, tipe yang otomatis (dari Noval, 30 Des 2026)
Mesin lain (723 dan 1353), untuk perbandingan:
- Menu Laser tidak dinyalakan dengan tangan: "sensor auto contour akan otomatis mendeteksi mark".
- Tandanya empat siku L di pojok desain. Pisau ditaruh di dalam siku kanan bawah, lalu mesin mencari keempat tanda sendiri.
- Software: StarCut untuk CorelDraw (dengan dongle) atau Anycut Basic+Arms. Di Anycut ada pilihan "Manual" dan "Automatic ARMS".

### Berkas setelan AnyCut (30 Des 2026)
Dibaca dari berkas setelan biasa di dalam installer AnyCut Basic + Arms (2020), tanpa membongkar programnya. Ini petunjuk tentang tipe mesin, bukan bukti tentang mesin ini:
- Tipe tanpa pencari tanda: JK-721 dan NXL 721. Setelannya DMPL, tanpa perintah pencari tanda.
- Tipe dengan pencari tanda: antara lain NXL 721AC, GC-720ABJ, dan JK-720ABJ. Setelannya HPGL dan diawali `JKARMS;IN;`.
- Perintah mencari tandanya `TB25,x,y;CT1;`. Sebagian tipe mengirim `TB24;` lebih dulu. x dan y tampaknya jarak antar tanda. Kalau gagal, AnyCut mengirim `IN;PU400,400;`.
- Tanda di setelan lama: empat siku L di pojok, panjang kaki 20 mm dan tebal 1 mm.
- Kecepatan dan tekanan: untuk JK-721 dan NXL 721, perintah tekanannya kosong, dan pembuka datanya tidak memuat kecepatan maupun tekanan. Ini cocok dengan tes di mesin (keduanya diabaikan). Perintah `FS` hanya terisi di tipe lain: JKF-6090 dan tipe berkamera (GC-721CAM, GC-1351CAM). Perintah kecepatan DMPL `V` ada di setelan JK-721, tetapi tidak dipakai di pembukanya. Di mesin ini `V` diabaikan (dites 31 Des 2026).
- Belum diketahui: jawaban mesin setelah mencari tanda, dan arti tepat x dan y.

### Dua video demo (dari Noval, 30 Des 2026)
Mesinnya bukan mesin ini, jadi isinya petunjuk:
- JK-1351 dengan AnyCut (2016): mode "Manual - 4 points". Titik merah dibidik ke empat tanda + dengan tombol panah, langkah terkecil 0,1 mm, setelah jarak laser ke pulpen diukur sekali. Jarak di video itu 12,9 mm ke kanan dan 8,9 mm ke depan pisau. Arahnya sama dengan laser mesin ini.
- XL Pro V: di AnyCut dipilih sebagai "JinKa-ARMS V3" dengan "Automatic ARMS". Pisau ditaruh di dalam siku L kanan depan, Origin ditekan, lalu kepala mencari sendiri keempat siku.

### Di Raspberry Pi (26 Des 2026)
- Raspberry Pi 4B dengan Ubuntu 24 mengenali mesin tanpa driver tambahan. Kernel memasang `usblp` sebagai `usblp0` (USB full speed, pembuat `XILI`).
- Antarmuka USB-nya kelas printer (7), nomor 0, alternate 0, protokol 2 (dua arah).
- Baru dikenali saja. Mengirim data dari Pi belum dites.

### Bidang kerja (dibaca Noval di penggaris mesin, 24 Des 2026)
- Penggaris depan 0 sampai 72 cm, angka 0 di kanan.
- Pisau di titik nol (paling kanan) ada di angka 9,5 cm, dan mentok kiri di 69 cm. Jarak jangkau kepala: **59,5 cm**, bukan 63 cm seperti bawaan v1.
- Angka penggaris = 9,5 cm + posisi melintang dari titik nol paling kanan. Kalau Origin digeser ke kiri, lebar yang tersisa = 69 cm - angka penggaris di posisi Origin.
- Ada roller penarik bahan dan 3 roda penjepit.
- Roller penarik terbagi dua. Celahnya ada di angka 36 sampai 37 cm (dibaca Noval, 27 Des 2026), jadi tengahnya 27 cm dari titik nol. Roda penjepit di atas celah itu tidak menekan bahan ke roller, jadi letakkan di luar celah.
- Celah roller lebarnya 1 cm, dan satu klip (roda penjepit) lebarnya 3 cm. Di kiri dan kanan celah, ujung roller masing-masing 1 cm halus tanpa tekstur (foto dan ukuran Noval, 27 Des 2026). Jadi 3 cm di sana dihindari, dan tengah klip minimal 3 cm dari tengah celah. Apakah bagian halus itu benar kurang mencengkeram belum dites; ini pilihan yang aman.
- Roller ada di belakang pisau (sisi jauh dari pemakai), jaraknya 1 sampai 1,1 cm dari alur pisau ke titik roda karet menyentuh roller (diukur Noval, 27 Des 2026; sebelumnya diperkirakan 2 cm). Akibatnya, ujung lembaran sudah lepas dari roller saat dipotong. App menandai 1,5 cm terakhir, sedikit lebih panjang untuk lembar yang terpasang miring, dan memberi peringatan, tidak memblokir.
- Letak tanda + ketiga tetap dihitung 2 cm dari ujung lembaran (`MARKS_END_MM`), supaya cocok dengan lembar yang sudah dicetak atau digambar.

## Belum terbukti (tanyakan atau tes)
- Kecepatan sebenarnya untuk angka panel selain 20 dan 57.
- Potong setelah tanda dicatat, tanpa ke pojok lembar dulu. Sejak 2 Jan 2027 pisau langsung dari tanda terakhir ke bentuk pertama. Sebelumnya app mengirimnya ke pojok lembar dulu, yang oleh Noval terlihat seperti pulang ke titik nol. Koordinat garis potongnya sama; yang perlu dilihat di mesin: gerakan awalnya, dan bentuk pertama tetap pas.
- Setelan v1 yang akhirnya dipakai saat berhasil (HPGL atau DMPL, sinyal aktivasi CDC menyala atau tidak). Diasumsikan bawaan.
- Nomor endpoint USB. App menampilkannya saat terhubung. Kelas antarmukanya sudah terbukti.
- Mengirim ke mesin dari Raspberry Pi lewat `/dev/usb/lp0`, dan apakah sambungan USB-nya stabil selama satu potongan penuh.
- Cetak lalu potong dengan printer asli: skala dan ketelitian printernya, dan selisih akhir garis potong terhadap cetakan. Targetnya di bawah 1 mm. Mencatat tanda dan memotongnya sudah terbukti dengan pulpen.
- Lapisan warna polyflex: apakah tumpukannya benar sekitar 1 mm di hasil potong, dan apakah 1 mm cukup untuk ketelitian heat press.
- Apakah tombol Origin menggeser batas gerak mesin sendiri. Anggap tidak: batas ujung 69 cm harus dijaga app.
- Apakah bahan benar bergeser di 1,5 cm terakhir lembaran.
- Ujung kiri dan kanan roller. Dari foto, tekstur di kanan masih ada sampai sekitar 10,5 cm. Saran klip di app menganggap roller ada di seluruh jangkauan pisau.
- Apakah `IN;` mengubah titik nol. v1 menghindarinya dengan mengirim `IN;` hanya sekali per koneksi.
- Memotong dari kartu SD tanpa komputer. Menunya ada, tetapi slot dan jenis berkasnya belum diketahui.
- Kapasitas buffer (1 sampai 4 MB menurut buku 721 lama). v1 menahan sekitar 1024 byte data yang belum dieksekusi.
- Jarak titik laser ke ujung pisau, dan ketelitian membidik tanda + dengan titik merah. App mengukurnya dengan "Potong tanda + kecil". Belum dites di mesin.
- Apakah ada sensor yang bisa membaca tanda sendiri. Kemungkinan besar tidak: halaman produk XL-721E dari Kaxing menulis "semi-automatic contour cutting with laser eye", jadi tandanya dibidik dengan tangan. Selain itu, modul lasernya di foto hanya terlihat punya dua kabel (merah dan hitam), dan menu serta tombolnya cocok dengan XL Pro 2, yang lasernya dinyalakan dengan tangan. Yang membuat ragu: buku XL Pro 2 juga menulis "Contour Cut Sensor: Ada". Sampai terbukti, app tetap memakai tanda + yang dicatat dengan mata.
- Apakah mesin ini mengenal perintah contour cut otomatis (lihat "Berkas setelan AnyCut"). Belum pernah dikirim ke mesin.

## Protokol
- HPGL absolut: `IN;` `PUx,y;` `PDx,y;` `PU;`. Satu titik per perintah.
- Jangan pakai `PR` (relatif). SK-720L mengabaikannya dan kepala menabrak ujung.
- Transport: bulk OUT, lebih disukai kelas antarmuka 7 (printer), lalu 10, lalu 255. Potongan sekitar 64 byte. USB NAK adalah flow control alaminya.
- Mesin tidak melaporkan posisi atau progres. Posisi di app hanya hitungan.
- Membatalkan pengiriman tidak menghentikan data yang sudah di buffer. App menambahkan `PU;` di belakangnya supaya pisau terangkat. Darurat: tombol Offline/Pause atau sakelar daya.
- Setelah batal di tengah jalan: tutup koneksi, minta Reset mesin, anggap posisi tidak diketahui.
- Di Linux, driver `usblp` biasanya menyediakan mesin ini sebagai `/dev/usb/lp0`. Nomornya bisa berubah setelah kabel dicolok ulang.

## Kompensasi pisau (drag knife)
- Offset bawaan 0,25 mm, overcut 1 mm. Untuk pulpen keduanya 0.
- Poros digeser maju sejauh offset, lalu diberi busur di sudut di atas 20 derajat. Lihat `toolpath()` di v1.
- Kurva disederhanakan dengan toleransi 0,02 mm supaya data tidak lebih lambat dari pisau.
- Bentuk kecil dipotong sebelum bentuk yang mengelilinginya. Bentuk yang sama besar dipotong menurut urutan objeknya (sejak 2 Jan 2027).

## Rujukan mesin sejenis
- https://hfkaxing.en.made-in-china.com/product/tjDnGexlvfVv/China-Kaxing-Drawing-Graphic-Text-Pattern-Cutting-Plotter-with-USB-Driver.html (XL-721E, halaman produk)
- https://github.com/CodeBrauer/cutting-plotter-macos (SK-720L, kelas printer, HPGL)
- https://github.com/mcmartnor/vevor-cutter-macos (VID/PID sama tetapi chip CH554, perilaku bisa berbeda)
- https://blog.abysm.org/2021/03/vinyl-cutter-driver/ (0483:5750 = printer, 0483:5740 = COM virtual)
- https://wiki.london.hackspace.org.uk/view/Equipment/OldVinylCutter (Jinka JK721)
- https://wiki.london.hackspace.org.uk/w/images/4/42/VinylCutter_User_Manual_-_Jinka_721.pdf (buku panduan seri 360 sampai 1351)
- https://cdn.shopify.com/s/files/1/1163/1976/files/Vevor-KZJHRJBJSDDZJWUESV1-VinylCutter34.pdf (buku panduan VEVOR, menu Setup di halaman 11)
