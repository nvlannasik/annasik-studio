# Kertas transfer

Disetujui Noval 1 Jan 2027. Lanjutan dari "Rencana berikutnya" di `docs/ROADMAP.md`.

## Tujuan
Noval mau mencoba mencetak desain di kertas transfer dengan L8050, lalu menempelkannya ke kaos. Hampir seluruh jalurnya sudah ada: desain di A4, cermin, cetak dengan tanda, potong mengikuti cetakan, dan melihat hasilnya di kaos. Yang belum: app tidak mengenal bahannya, dan malah memperingatkan kalau desainnya dicerminkan.

**Tidak termasuk:** suhu dan waktu press (ikuti kemasan kertasnya), sublimasi, DTF, dan pencarian tanda otomatis.

## Dua macam kertas
| | Kain terang | Kain gelap |
|---|---|---|
| Ditempel | gambar menghadap ke bawah | gambar menghadap ke atas |
| Cermin | wajib | jangan |
| Lapisannya | hampir bening, putih ikut warna kaos | tidak tembus |

Sumber: halaman bantuan Epson Eropa dan dua penjual kertas transfer, dibaca lewat ringkasan pencarian. Kemasan kertasnya yang menentukan.

## Yang dibuat
1. Dua jenis bahan baru, `transferLight` dan `transferDark`. Masing-masing mengingat setelan pisau dan harganya sendiri, seperti jenis lain.
2. Arah cermin yang salah disebut di bawah panel, di samping tombol cetak dan potong, dengan satu tombol untuk membetulkannya. Juga kalau desainnya hanya dicetak lalu digunting.
3. Petunjuk di tombol cetak: jangan mencerminkan lagi di printer (Flip Horizontal). Gambarnya akan terbalik dua kali, dan tandanya tidak cocok lagi dengan garis potong.
4. Tampilan Kaos: dengan kertas kain terang, warna desain dikalikan dengan warna kaos, di gambar, di foto sendiri, dan di 3D. Ada peringatan kalau kaosnya gelap.

## Pilihan lain
- **Hanya dokumentasi** (pakai "Stiker hasil print" lalu cerminkan): app tetap memberi peringatan yang salah, dan setelan pisaunya tercampur dengan stiker.
- **Mode terpisah seperti Kartu:** isinya akan sama dengan yang sudah ada.

## Batasan
- HPGL dan golden file tidak berubah. Jenis bahan hanya menyimpan setelan.
- `printOn` di `core` tetap fungsi murni. Teks baru dalam dua bahasa.

## Urutan
- [x] `settings.ts`: jenis bahan dan `needsMirror`. Unit test.
- [x] `core/mockup.ts`, `shirt.ts`, `shirtScene.ts`: kertas yang bening. Unit test dan tes browser 2D, foto sendiri, dan 3D.
- [x] `App.tsx`, `Inspector.tsx`, `PrintCut.tsx`, `MockupPanel.tsx`: peringatan dan petunjuk. Tes browser, juga dalam bahasa Inggris.
- [x] USER_GUIDE, README, ARCHITECTURE, ROADMAP.

## Belum terbukti
- Apakah mesin memotong kertas transfer dengan bersih, dan dengan tekanan berapa.
- Apakah kertas transfer merek lain masuk ke L8050 dengan lancar. Panduannya hanya menyebut Epson Iron-On Cool Peel, satu lembar sekali muat.
