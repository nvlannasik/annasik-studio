import { expect, test } from '@playwright/test';
import {
  busyPhoto,
  button,
  closePrint,
  colorsAt,
  field,
  file,
  openCard,
  print,
  row,
  save,
  side,
  tab,
} from './cardPage';

type Mock = { o: string[] };
test.beforeEach(({ page }) => openCard(page));

test('a photo with a busy background goes on a card, covers it, and is printed at real size', async ({
  page,
}) => {
  await page.getByTestId('file').setInputFiles(await busyPhoto(page));
  await expect(page.getByRole('status')).toHaveText('Gambar ditambahkan ke kartu.');
  await button(page, 'Penuhi kartu').click();
  await expect(field(page, 'Lebar')).toHaveValue('89.6');
  await expect(field(page, 'Tinggi')).toHaveValue('58');
  await expect(field(page, 'Jarak dari kiri')).toHaveValue('-2');

  await print(page, 'Cetak kartu');
  // To the very corners, without a white edge.
  expect(
    await colorsAt(page, [
      [0.2, 0.2],
      [42, 27],
      [44, 27],
      [85.8, 53.8],
    ]),
  ).toEqual(['red', 'red', 'blue', 'blue']);
  await closePrint(page);

  // Three times as large, only the left part is still seen.
  await field(page, 'Perbesar gambar').fill('3');
  await field(page, 'Geser gambar kiri-kanan').fill('0');
  await print(page, 'Cetak kartu');
  expect(await colorsAt(page, [[85, 27]])).toEqual(['red']);
  await closePrint(page);

  await page.getByRole('radio', { name: 'Oval' }).check();
  await print(page, 'Cetak kartu');
  expect(
    await colorsAt(page, [
      [2, 2],
      [43, 27],
    ]),
  ).toEqual(['white', 'red']);
  await closePrint(page);

  // Last, because making it ends the print.
  await print(page, 'Cetak kartu');
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  const box = /MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(pdf)!;
  expect(Math.abs(Number(box[1]) - (86 / 25.4) * 72)).toBeLessThan(1);
  expect(Math.abs(Number(box[2]) - (54 / 25.4) * 72)).toBeLessThan(1);
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});

test('print can be turned on the paper and moved, and a test card shows how far', async ({ page }) => {
  await button(page, 'Tambah bentuk').click();
  await page.getByRole('menuitem', { name: 'Kotak', exact: true }).click();
  await page.getByLabel('Kunci perbandingan').uncheck();
  await page.locator('input[type="color"]').first().fill('#ff0000');
  await field(page, 'Lebar').fill('20');
  await field(page, 'Tinggi').fill('10');
  await field(page, 'Jarak dari kiri').fill('0');
  await field(page, 'Jarak dari atas').fill('0');
  await print(page, 'Cetak kartu');
  expect(
    await colorsAt(page, [
      [1, 1],
      [19.5, 9.5],
      [21, 5],
      [10, 11],
    ]),
  ).toEqual(['red', 'red', 'white', 'white']);
  await closePrint(page);

  await tab(page, 'Cetak');
  await page.getByLabel('Putar 90° di kertas').check();
  await field(page, 'Geser ke kanan').fill('-3');
  await field(page, 'Geser ke bawah').fill('2');
  await expect(page.getByText('Ukuran kertasnya 54 x 86 mm')).toBeVisible();
  await print(page, 'Cetak kartu');
  // The left upper corner of the card is now at the right, 3 mm further to the left and 2 mm lower.
  expect(
    await colorsAt(page, [
      [50, 3],
      [52, 3],
      [41.5, 21.5],
      [50, 1],
      [40, 10],
    ]),
  ).toEqual(['red', 'white', 'red', 'white', 'white']);
  await closePrint(page);

  // Kept for this printer, not for this card.
  await page.reload();
  await tab(page, 'Cetak');
  await expect(field(page, 'Geser ke kanan')).toHaveValue('-3');
  await print(page, 'Cetak kartu uji');
  await expect(page.locator('.print-sheet text')).toHaveCount(8);
  await expect(page.locator('.print-sheet path[fill="#ff0000"]')).toHaveCount(0);
});

test('each side has its own objects, which are saved, hidden and undone without the other', async ({
  page,
}) => {
  await button(page, 'Tambah teks').click();
  await field(page, 'Teks').fill('Budi');
  await tab(page, 'Cetak');
  await page.getByLabel('Ada sisi belakang').check();
  await side(page, 'Belakang');
  await expect(page.getByText('Belum ada yang dicetak di sisi ini.')).toBeVisible();
  await expect(button(page, 'Cetak sisi belakang')).toBeDisabled();
  await expect(row(page, 'Budi')).toHaveCount(0);
  await button(page, 'Tambah bentuk').click();
  await page.getByRole('menuitem', { name: 'Lingkaran' }).click();
  await expect(row(page, 'Lingkaran')).toBeVisible();
  await button(page, 'Sembunyikan Lingkaran').click();
  await button(page, 'Tampilkan Lingkaran').click();

  const saved = await save(page);
  expect(JSON.parse(saved.toString())).toMatchObject({ version: 3, card: { hasBack: true } });
  await button(page, 'Baru').click();
  await page.getByRole('menuitem', { name: 'Desain untuk dipotong' }).click();
  await expect(button(page, 'Potong sekarang')).toBeVisible();
  await page
    .getByTestId('project-file')
    .setInputFiles({ name: 'a.annasik', mimeType: 'application/json', buffer: saved });
  await expect(row(page, 'Budi')).toBeVisible();
  await expect(row(page, 'Lingkaran')).toHaveCount(0);
  await side(page, 'Belakang');
  await expect(row(page, 'Lingkaran')).toBeVisible();

  // The step before the file was opened is the card as it was, never the design.
  await button(page, 'Urungkan').click();
  await expect(button(page, 'Cetak sisi belakang')).toBeEnabled();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(row(page, 'Budi')).toBeVisible();
});

test('the design to cut and the card stay beside each other', async ({ page }) => {
  const view = (name: string) =>
    page.getByRole('group', { name: 'Tampilan' }).getByRole('radio', { name }).check();
  await button(page, 'Tambah teks').click();
  await field(page, 'Teks').fill('Budi');
  await view('Bahan');
  await expect(row(page, 'Budi')).toHaveCount(0);
  await page.getByTestId('file').setInputFiles(file('samples/contoh.svg'));
  await expect(button(page, 'Unduh .plt')).toBeEnabled();

  // At once, while the outlines of the new words are still made.
  await view('Kartu');
  await field(page, 'Teks').fill('Budi Santoso');
  await view('Kaos');
  await view('Kartu');
  await expect.poll(async () => Number(await field(page, 'Lebar').inputValue())).toBeGreaterThan(30);
  await expect(row(page, 'contoh.svg')).toHaveCount(0);

  // Each has steps of its own.
  await view('Bahan');
  await button(page, 'Urungkan').click();
  await expect(row(page, 'contoh.svg')).toHaveCount(0);
  await expect(button(page, 'Urungkan')).toBeDisabled();
  await button(page, 'Ulangi').click();
  await view('Kartu');
  await expect(row(page, 'Budi Santoso')).toBeVisible();

  await page.waitForTimeout(600);
  await page.reload();
  await expect(row(page, 'Budi Santoso')).toBeVisible();
  await view('Bahan');
  await expect(row(page, 'contoh.svg')).toBeVisible();
  // A new card does not touch the design.
  await button(page, 'Baru').click();
  await page.getByRole('menuitem', { name: 'Kartu untuk dicetak' }).click();
  await expect(row(page, 'Budi Santoso')).toHaveCount(0);
  await view('Bahan');
  await expect(row(page, 'contoh.svg')).toBeVisible();
});

test('other words keep the side they are aligned to, and a turned card keeps its background', async ({
  page,
}) => {
  await button(page, 'Tambah teks').click();
  await page.getByRole('radio', { name: 'Kiri', exact: true }).check();
  await field(page, 'Jarak dari kiri').fill('6');
  await field(page, 'Teks').fill('Nama yang panjang');
  await expect.poll(async () => Number(await field(page, 'Lebar').inputValue())).toBeGreaterThan(30);
  await expect.poll(async () => Number(await field(page, 'Jarak dari kiri').inputValue())).toBeCloseTo(6, 0);

  await button(page, 'Tambah bentuk').click();
  await page.getByRole('menuitem', { name: 'Kotak', exact: true }).click();
  await button(page, 'Penuhi kartu').click();
  await tab(page, 'Cetak');
  await page.getByRole('radio', { name: 'Tegak' }).check();
  await expect(field(page, 'Lebar kartu')).toHaveValue('54');
  await tab(page, 'Objek');
  await row(page, 'Kotak').click();
  await expect(field(page, 'Lebar')).toHaveValue('58');
  await expect(field(page, 'Tinggi')).toHaveValue('89.6');
});

test('nothing on a card can reach the machine', async ({ page }) => {
  await button(page, 'Baru').click();
  await page.getByRole('menuitem', { name: 'Desain untuk dipotong' }).click();
  await button(page, 'Hubungkan mesin').click();
  await expect(button(page, 'Putuskan')).toBeVisible();
  const before = await page.evaluate(() => (window as unknown as Mock).o.length);
  await button(page, 'Baru').click();
  await page.getByRole('menuitem', { name: 'Kartu untuk dicetak' }).click();
  await page.getByTestId('file').setInputFiles(file('samples/contoh.svg'));
  await expect(row(page, 'contoh.svg')).toBeVisible();
  for (const name of ['Potong sekarang', 'Tes huruf F', 'Keliling desain'])
    await expect(button(page, name)).toBeHidden();
  // As if a drag on the card moved the blade.
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => (window as unknown as Mock).o.length)).toBe(before);
  await expect(button(page, 'Putuskan')).toBeVisible();
});
