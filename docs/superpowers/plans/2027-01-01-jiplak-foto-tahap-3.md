# Jiplak dari foto, tahap 3 Implementation Plan

**Goal:** satu baris huruf hasil jiplakan diganti teks asli dengan font yang paling mirip, di tempat dan ukuran yang sama.

**Architecture:** `core/letters.ts` memisahkan huruf dan menilai satu font. `text` memberi huruf dari font dan lebar huruf (`stretch`). `web/matching.ts` mencoba semua font di Web Worker sendiri. Baris teks disimpan di samping bentuknya selama mengedit, lalu menjadi objek teks biasa di desain.

**Spec:** `docs/superpowers/specs/2027-01-01-jiplak-foto-design.md`

## Keputusan
- Huruf dibandingkan satu per satu pada kotak yang sama besar, jadi ukuran dan lebarnya tidak berpengaruh. Font yang butuh lebar berbeda untuk tiap huruf mendapat nilai lebih rendah.
- Huruf yang menempel atau pecah dipasangkan menurut lebarnya, jadi jumlah bentuk tidak harus sama dengan jumlah huruf.
- Lebar huruf dari median semua huruf. Jarak huruf dihitung supaya ujung kiri dan kanan barisnya pas.
- App tidak membaca tulisannya. Yang mengetik tetap diingatkan untuk memeriksa angkanya.
- "Cari font" sekaligus meminta izin membaca font komputer. Kalau ditolak, hanya font bawaan dan unggahan yang dicoba. Font di atas 5 MB dilewati dan hanya diminta sekali: itu font CJK dan emoji, dan memuat semuanya butuh 2 GB.
- Worker ditutup setelah mencari, supaya memori semua font kembali.
- Teks di atas bentuk lain hanya dicetak. Teks yang berdiri sendiri dipotong seperti bentuk di sekitarnya.
- Baris yang miring atau melengkung tidak diikuti. Meluruskan foto sudah mengerjakan itu.

## Global Constraints
- HPGL dan golden file tidak berubah. Proyek lama tanpa `stretch` berarti 1.
- Font tidak dikirim ke mana pun. Contoh di tes adalah gambar buatan.
- Semua teks ada di `en.ts`.

## Review Focus
- Font yang rusak, tidak bisa dibaca, atau tidak punya semua huruf dilewati, dan pencarian tetap selesai.
- Ruang ditutup saat mencari: tidak ada hasil yang muncul belakangan.
- Semua bentuk diganti teks: desain hanya berisi teks, tanpa objek kosong.
- Jiplakan yang diputar, diperbesar, atau dicermin: teksnya jatuh di tempat hurufnya.
- Simpan dan buka proyek: font komputer ikut, dan lebar huruf tetap.

## Task 1: `core/letters.ts` dan `stretch` di `text`
- [x] Unit test: font yang benar menang, walaupun hurufnya dirampingkan, direnggangkan, atau menempel; ukuran dan letaknya kembali.

## Task 2: pencarian dan panel "Ganti jadi teks"
- [x] Tes browser: ganti, pilih font lain, ubah kata, urungkan, font rusak, tutup saat mencari.

## Task 3: teks masuk ke desain
- [x] Tes browser: letak setelah diputar dan dicermin, hanya dicetak di atas bentuk, simpan dan buka, kartu, bahasa Inggris.

## Task 4: Dokumentasi
USER_GUIDE, README, ARCHITECTURE, ROADMAP.
