import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import {
  busyPhoto,
  button,
  closePrint,
  colorsAt,
  field,
  file,
  openCard,
  photo,
  print,
  row,
  tab,
} from './cardPage';

test.beforeEach(({ page }) => openCard(page));

const UNITS = 39.474;
const received = (page: Page) => page.evaluate(() => (window as unknown as { o: string[] }).o.join(''));
/** A card that is red on the left and blue on the right, once for each of so many people. */
async function cards(page: Page, count: number) {
  await page.getByTestId('file').setInputFiles(await busyPhoto(page));
  await button(page, 'Penuhi kartu').click();
  await tab(page, 'Data');
  await page.evaluate(
    (text) => {
      navigator.clipboard.readText = async () => text;
    },
    ['Nama', ...Array.from({ length: count }, (_, i) => `Orang ${i + 1}`)]
      .map((name) => `${name}\tx`)
      .join('\n'),
  );
  await button(page, 'Tempel tabel').click();
  await expect(page.getByText(`Kartu 1 dari ${count}`)).toBeVisible();
}
async function openSheet(page: Page) {
  await tab(page, 'Cetak');
  await page.getByRole('radio', { name: 'Stiker untuk kartu' }).check();
  await expect(button(page, 'Cetak lembar')).toBeEnabled();
}
/** Around each line that is cut, in mm from the left upper corner of the paper. */
async function cutBoxes(page: Page) {
  const download = page.waitForEvent('download');
  await button(page, 'Unduh .plt').click();
  const plt = readFileSync(await (await download).path(), 'utf8');
  return [...plt.matchAll(/PU\d+,\d+;(?:PD\d+,\d+;)+/g)].map(([line]) => {
    const points = [...line.matchAll(/(\d+),(\d+)/g)].map(([, along, across]) => [
      210 - Number(across) / UNITS,
      297 - Number(along) / UNITS,
    ]);
    const [xs, ys] = [points.map(([x]) => x!), points.map(([, y]) => y!)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
  });
}
async function connect(page: Page) {
  await tab(page, 'Mesin');
  await page.getByText('Pengaturan mesin', { exact: true }).click();
  await field(page, 'Kirim bertahap mengikuti kecepatan mesin').uncheck();
  await button(page, 'Hubungkan mesin').click();
  await expect(button(page, 'Putuskan')).toBeVisible();
}
/** The sheet lies with its corner at the start of the cut. */
async function recordMarks(page: Page) {
  await button(page, 'Catat tanda 1').click();
  for (const n of [2, 3]) {
    await button(page, `Geser ke tanda ${n}`).click();
    await expect(button(page, `Catat tanda ${n}`)).toBeEnabled();
    await button(page, `Catat tanda ${n}`).click();
  }
  await expect(page.getByRole('status')).toContainText('ukuran 100%, miring 0°');
}

test('cards are printed on a sheet of stickers, exactly where these are cut', async ({ page }) => {
  await cards(page, 3);
  await openSheet(page);
  await expect(page.getByText('Stiker di lembar ini: 3.')).toBeVisible();
  await tab(page, 'Mesin');
  await field(page, 'Offset pisau').fill('0');
  await field(page, 'Overcut').fill('0');
  const boxes = await cutBoxes(page);
  expect(boxes).toHaveLength(3);
  for (const { width, height } of boxes) {
    // Turned, because more of them fit like that. 0.5 mm smaller than the card on every side.
    expect(width).toBeCloseTo(53, 1);
    expect(height).toBeCloseTo(84.6, 1);
  }
  await tab(page, 'Cetak');
  await print(page, 'Cetak lembar');
  await expect(page.locator('.print-sheet .mark')).toHaveCount(3);
  await expect(page.locator('.print-sheet .sticker')).toHaveCount(3);
  // Beside the stickers, and between the marks.
  expect(
    await colorsAt(page, [
      [205, 240],
      [20, 240],
      [105, 150],
      [205, 288],
    ]),
  ).toEqual(Array(4).fill('white'));
  for (const { left, top, width, height } of boxes) {
    const middle = left + width / 2;
    expect(
      await colorsAt(page, [
        [middle, top + 3],
        [middle, top + height - 3],
        // The color goes on past the line, but not on to the next sticker.
        [middle, top - 0.7],
        [middle, top + height + 0.7],
        [left - 0.7, top + 10],
        [left + width + 0.7, top + 10],
        [middle, top - 1.3],
        [middle, top + height + 1.3],
        // Its corners are round.
        [left - 0.7, top - 0.7],
      ]),
    ).toEqual(['red', 'blue', 'red', 'blue', 'red', 'red', 'white', 'white', 'white']);
  }
  await closePrint(page);
  // At its real size again. Making a PDF also closes the sheet.
  await print(page, 'Cetak lembar');
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await closePrint(page);

  // The front and the back are stickers of their own, and an empty side is none.
  await page.getByLabel('Ada sisi belakang').check();
  await expect(page.getByText('Stiker di lembar ini: 3.')).toBeVisible();
  await tab(page, 'Objek');
  await page.getByRole('radio', { name: 'Belakang', exact: true }).check();
  await button(page, 'Tambah teks').click();
  await button(page, 'Lihat lembar stiker').click();
  await expect(page.getByText('Stiker di lembar ini: 6.')).toBeVisible();
  await field(page, 'Jumlah tiap kartu').fill('2');
  await expect(field(page, 'Lembar A4').locator('option')).toHaveText([
    'Lembar 1 dari 2: kartu 1 sampai 3',
    'Lembar 2 dari 2: kartu 3',
  ]);
});

test('nobody gets the photo of somebody else, also with several stickers for each', async ({ page }) => {
  await tab(page, 'Data');
  await page.getByTestId('csv-file').setInputFiles({
    name: 'data.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('nama\nBudi\nSiti\nAndi'),
  });
  await page
    .getByTestId('photo-files')
    .setInputFiles([await photo(page, 'budi.jpg', '#ff0000'), await photo(page, 'andi.jpg', '#0000ff')]);
  await expect(page.getByRole('status')).toHaveText('2 foto dipasang.');
  await button(page, 'Foto').click();
  await openSheet(page);
  await expect(page.locator('.problems')).toContainText('Siti (foto)');
  await field(page, 'Jumlah tiap kartu').fill('2');
  await expect(page.getByText('Stiker di lembar ini: 6.')).toBeVisible();
  await expect(button(page, 'Cetak lembar')).toBeEnabled();
  await print(page, 'Cetak lembar');
  // From the right to the left, and then the row behind it. The frame is in the middle of its card.
  const middles = [0, 1, 2, 3, 4, 5].map((i): [number, number] => [
    198 - 26.5 - (i % 3) * 55,
    285 - 42.3 - Math.floor(i / 3) * 86.6,
  ]);
  expect(await colorsAt(page, middles)).toEqual(['red', 'red', 'white', 'white', 'blue', 'blue']);
  await closePrint(page);
  // To the card that lacks something.
  await page.locator('.problems').getByRole('button').click();
  await expect(page.getByText('Kartu 2 dari 3')).toBeVisible();
});

test('two sheets are cut apart from each other, each by its own marks', async ({ page }) => {
  test.slow();
  await cards(page, 12);
  await openSheet(page);
  const sheet = field(page, 'Lembar A4');
  await expect(sheet.locator('option')).toHaveText([
    'Lembar 1 dari 2: kartu 1 sampai 9',
    'Lembar 2 dari 2: kartu 10 sampai 12',
  ]);
  const cut = button(page, 'Potong sekarang');
  const linesOf = (plt: string) => plt.match(/PU\d+,\d+;PD/g)?.length ?? 0;
  await connect(page);
  await expect(cut).toBeDisabled();
  await recordMarks(page);
  let before = (await received(page)).length;
  await cut.click();
  await expect(page.getByRole('status')).toContainText('buka lembar berikutnya');
  expect(linesOf((await received(page)).slice(before))).toBe(9);
  await tab(page, 'Cetak');
  await expect(sheet.locator('option').first()).toHaveText(
    'Lembar 1 dari 2: kartu 1 sampai 9 (sudah dipotong)',
  );

  // It is another sheet of paper, so nothing is known about where it lies.
  await button(page, 'Buka lembar 2').click();
  await expect(sheet).toHaveValue('1');
  await expect(cut).toBeDisabled();
  await expect(button(page, 'Catat tanda 1')).toBeVisible();
  before = (await received(page)).length;
  await button(page, 'Ke nol').click();
  await expect(button(page, 'Catat tanda 1')).toBeEnabled();
  await recordMarks(page);
  before = (await received(page)).length;
  await cut.click();
  await expect(page.getByRole('status')).toContainText('Tunggu mesin selesai memotong');
  expect(linesOf((await received(page)).slice(before))).toBe(3);
  await expect(button(page, 'Buka lembar 3')).toHaveCount(0);
  await expect(button(page, 'Pakai sisa lembar ini')).toHaveCount(0);
});

test('the design and the stickers never use the marks or the blade of each other', async ({ page }) => {
  await cards(page, 1);
  await page.getByRole('radio', { name: 'Bahan' }).check();
  await page.getByTestId('file').setInputFiles(file('samples/contoh.svg'));
  await page.getByRole('tab', { name: 'Bahan', exact: true }).click();
  await page.getByLabel('Ukuran bahan').selectOption('A4 tegak (210 x 297 mm)');
  await page.getByLabel('Cetak dulu, lalu potong mengikuti cetakan').check();
  await connect(page);
  await field(page, 'Tekanan di panel').fill('87');
  await recordMarks(page);
  const cut = button(page, 'Potong sekarang');
  await expect(cut).toBeEnabled();

  // Only looking at the card changes nothing.
  await page.getByRole('radio', { name: 'Kartu' }).check();
  await page.getByRole('radio', { name: 'Bahan' }).check();
  await expect(cut).toBeEnabled();
  await page.getByRole('radio', { name: 'Kartu' }).check();
  await openSheet(page);
  await expect(cut).toBeDisabled();
  await tab(page, 'Mesin');
  await expect(field(page, 'Tekanan di panel')).toHaveValue('0');
  await field(page, 'Tekanan di panel').fill('55');
  await page.getByRole('radio', { name: 'Bahan' }).check();
  await tab(page, 'Mesin');
  await expect(field(page, 'Tekanan di panel')).toHaveValue('87');
  await expect(cut).toBeDisabled();
  await page.getByRole('radio', { name: 'Kartu' }).check();
  await openSheet(page);
  await tab(page, 'Mesin');
  await expect(field(page, 'Tekanan di panel')).toHaveValue('55');

  // With the other feed axis the sheet cannot be followed, so it is not cut at all.
  await button(page, 'Putuskan').click();
  await page.getByText('Pengaturan mesin', { exact: true }).click();
  await field(page, 'Arah gulungan').selectOption('Sumbu Y (belum dites)');
  await expect(button(page, 'Unduh .plt')).toBeDisabled();
  await tab(page, 'Cetak');
  await expect(page.getByText('Butuh arah gulungan sumbu X.').first()).toBeVisible();
  await expect(button(page, 'Cetak lembar')).toBeDisabled();
});

test('the sheet is only looked at, and says when the card changed after printing', async ({ page }) => {
  await cards(page, 2);
  await openSheet(page);
  await page.locator('main canvas').click();
  for (const key of ['Delete', 'ArrowLeft', 'ControlOrMeta+a', 'ControlOrMeta+d'])
    await page.keyboard.press(key);
  await tab(page, 'Objek');
  await expect(row(page, 'orang.jpg')).toHaveCount(1);
  await expect(field(page, 'Jarak dari kiri')).toHaveValue('-2');

  await button(page, 'Lihat lembar stiker').click();
  await print(page, 'Cetak lembar');
  await closePrint(page);
  const warning = page.getByText('Desain berubah sejak terakhir dicetak');
  await expect(warning).toBeHidden();
  await tab(page, 'Data');
  await field(page, 'Nama 2').fill('Budi');
  await button(page, 'Lihat lembar stiker').click();
  await expect(warning).toBeVisible();
  await button(page, 'Urungkan').click();
  await expect(warning).toBeHidden();
});

test('a pen draws the sheet of stickers in place of a printer', async ({ page }) => {
  await cards(page, 1);
  await openSheet(page);
  await connect(page);
  await tab(page, 'Cetak');
  await button(page, 'Gambar dengan pulpen').click();
  await expect(page.getByRole('status')).toContainText('Tunggu pulpen selesai');
  const drawn = await received(page);
  const downs = [...drawn.matchAll(/PU(\d+),(\d+);PD/g)].map(([, along, across]) =>
    [across, along].map((n) => Math.round(Number(n) / UNITS)),
  );
  // Three crosses, and then dashes around the sticker.
  expect(downs.slice(0, 6)).toEqual([
    [5, 8],
    [8, 5],
    [199, 8],
    [202, 5],
    [5, 269],
    [8, 266],
  ]);
  expect(downs.length).toBeGreaterThan(30);
  await expect(button(page, 'Potong sekarang')).toBeDisabled();
});
