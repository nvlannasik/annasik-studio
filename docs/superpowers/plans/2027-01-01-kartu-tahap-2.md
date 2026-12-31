# Kartu tahap 2 (data) Implementation Plan

**Goal:** satu layout kartu dan satu tabel menjadi banyak kartu, dan pindah antara desain potong dan kartu tanpa kehilangan salah satunya.

**Architecture:** Yang disimpan hanya layout dan tabel. `fill.ts` mengisi satu objek untuk satu baris; layar, pemeriksaan, dan cetak memakai fungsi yang sama. `useDesign` memberi UI objek yang sudah diisi, dan mengubah hasil geser atau ukur kembali menjadi layout. Desain potong dan kartu punya riwayat undo sendiri-sendiri.

**Spec:** `docs/superpowers/specs/2026-12-31-kartu-design.md`, bagian "Data" dan "Cetak langsung ke kartu".

## Global Constraints
- Kartu tidak pernah menjadi garis potong, dan golden file tidak berubah.
- Paling banyak 200 baris. Teks mengecil paling kecil sampai 60%. Foto data paling panjang 1000 piksel dan disimpan ulang tanpa data lokasi. QR punya tepi kosong 4 modul, dengan peringatan di bawah 0,4 mm per modul.
- Nama dan foto di tes adalah karangan. Tidak ada data yang keluar dari browser.
- Semua teks ada di `en.ts`.

## Review Focus
- Foto orang lain tercetak di kartu yang fotonya belum ada. Harus kosong dan disebut sebelum mencetak.
- Menggeser atau mengukur teks saat kartu ke-17 yang tampil tidak boleh mengubah tempatnya di kartu lain dengan cara yang tidak terlihat.
- Daftar yang diperpanjang di Google Sheets lalu ditempel lagi tidak boleh menggandakan orang atau menghilangkan foto.
- Sel berisi koma, tanda kutip, atau baris baru.
- Pindah ke kartu saat teks desain masih dimuat, lalu kembali.

## Task 1: Desain dan kartu berdampingan
`useDesign.ts` (dua riwayat, `showCard(isCard)`), `autosave.ts` (keduanya dalam satu transaksi), `TopBar.tsx` (Kartu sebagai tampilan keempat), `App.tsx`.
- [ ] Tes browser: pindah bolak-balik, undo tetap di pekerjaannya sendiri, dan keduanya kembali setelah halaman dimuat ulang.

## Task 2: Tabel dan isian
`table.ts` (`readTable`, `addRows`, `columnsOf`, `fillWords`, `emptyFields`, `matchPhotos`, `rowName`), `textLines.ts` (`outline`, `onSameLine`, dipindah dari `useDesign.ts`), `qr.ts` (`uqr`), `fill.ts` (`fill`, `unfill`, `prepare`, `problemsOf`).
- [ ] Unit test untuk setiap fungsi, termasuk `unfill(fill(o))` yang mengembalikan layout yang sama.

## Task 3: Foto dan berkas
`pictures.ts` (`shrinkPhoto`, foto tanpa piksel trace), `project.ts` (versi 3).
- [ ] Unit test: berkas bolak-balik, dan isi yang salah ditolak.

## Task 4: UI
`DataPanel.tsx`, `QrPanel.tsx`, `FieldButtons.tsx`, `CardPager.tsx`, `CardFooter.tsx`, `TextPanel.tsx`, `PhotoPanel.tsx`, `PrintSheet.tsx` (banyak halaman).
- [ ] Tes browser: 20 baris ditempel, foto dicocokkan, layout diubah sekali, PDF 20 halaman, QR terbaca kembali dengan `jsqr`, kartu yang kurang disebut, kedua bahasa.

## Task 5: Dokumentasi
USER_GUIDE, README, ARCHITECTURE, ROADMAP.
