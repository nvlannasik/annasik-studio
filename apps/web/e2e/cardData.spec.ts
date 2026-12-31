import { expect, type Page, test } from '@playwright/test';
import jsQR from 'jsqr';
import { button, closePrint, colorsAt, field, openCard, print, row, save, tab } from './cardPage';

test.beforeEach(({ page }) => openCard(page));

/** One color all over, as a photo of an invented person. */
const PEOPLE = ['Budi Santoso', 'Siti Aminah', 'Andi Wijaya', 'Dewi Lestari'];
async function photo(page: Page, name: string, color: string) {
  const base64 = await page.evaluate((color) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1500, 2000];
    const g = canvas.getContext('2d')!;
    g.fillStyle = color;
    g.fillRect(0, 0, 1500, 2000);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  }, color);
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}
const open = (page: Page, testId: string, name: string, text: string | Buffer) =>
  page.getByTestId(testId).setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
const pasteIn = (page: Page, label: string, text: string) =>
  field(page, label).evaluate((input, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
/** The words that a camera finds on a printed card. */
async function codeOn(page: Page, card: number) {
  const svg = page.locator('.print-sheet svg').nth(card);
  await svg.evaluate((e) => {
    e.setAttribute('width', '516');
    e.setAttribute('height', '324');
  });
  const shot = (await svg.screenshot()).toString('base64');
  const { data, width, height } = await page.evaluate(async (shot) => {
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const g = canvas.getContext('2d')!;
    g.drawImage(image, 0, 0);
    const { data, width, height } = g.getImageData(0, 0, image.width, image.height);
    return { data: [...data], width, height };
  }, shot);
  return jsQR(Uint8ClampedArray.from(data), width, height)?.data;
}
const pagesOf = async (page: Page) =>
  (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');

test('a list, photos and codes become one card for everyone', async ({ page }) => {
  test.slow();
  await tab(page, 'Data');
  const list = Array.from({ length: 20 }, (_, i) => `${PEOPLE[i] ?? `Orang ${i + 1}`}\t${1000 + i}`);
  await page.evaluate(
    (text) => {
      navigator.clipboard.readText = async () => text;
    },
    `${['Nama', 'NIP'].join('\t')}\n${list.join('\r\n')}`,
  );
  await button(page, 'Tempel tabel').click();
  await expect(page.getByRole('status')).toHaveText('20 baris ditambahkan.');
  await expect(page.getByText('Kartu 1 dari 20')).toBeVisible();

  // Its words are offered, so nothing has to be typed.
  await button(page, '{Nama}').click();
  await expect(field(page, 'Teks')).toHaveValue('{Nama}');
  await field(page, 'Jarak dari atas').fill('4');
  await button(page, 'Tambah bentuk').click();
  await page.getByRole('menuitem', { name: 'Kode QR' }).click();
  await expect(field(page, 'Isi QR')).toHaveValue('{NIP}');
  await field(page, 'Jarak dari kiri').fill('60');
  await field(page, 'Jarak dari atas').fill('30');

  await tab(page, 'Data');
  await page
    .getByTestId('photo-files')
    .setInputFiles([
      await photo(page, 'budi_santoso.JPG', '#ff0000'),
      await photo(page, 'Siti Aminah.jpg', '#0000ff'),
      await photo(page, 'IMG_0042.jpg', '#00ff00'),
    ]);
  await expect(page.getByRole('status')).toHaveText('2 foto dipasang.');
  // Nobody is guessed. It is paired by hand.
  await field(page, 'IMG_0042.jpg').selectOption('3. Andi Wijaya');
  await expect(page.getByRole('status')).toHaveText('1 foto dipasang.');
  await button(page, 'Foto').click();
  await field(page, 'Jarak dari kiri').fill('5');

  // The fourth has none, and must not get that of somebody else.
  const problems = page.locator('.problems');
  await expect(problems).toContainText('17 kartu perlu diperiksa');
  await problems.getByRole('button', { name: 'Dewi Lestari (foto)' }).click();
  await expect(page.getByText('Kartu 4 dari 20')).toBeVisible();

  await field(page, 'Kartu yang dicetak').selectOption('Dari nomor sampai nomor');
  await field(page, 'Sampai nomor').fill('4');
  await print(page, 'Cetak kartu (4)');
  await expect(page.locator('.print-sheet svg')).toHaveCount(4);
  const colors = [0, 1, 2, 3].map(async (card) => (await colorsAt(page, [[12, 27]], card))[0]);
  expect(
    await colors.reduce(
      async (all, next) => [...(await all), (await next)!],
      Promise.resolve([] as string[]),
    ),
  ).toEqual(['red', 'blue', 'green', 'white']);
  expect([await codeOn(page, 0), await codeOn(page, 3)]).toEqual(['1000', '1003']);
  await closePrint(page);

  await field(page, 'Kartu yang dicetak').selectOption('Semua (20)');
  await print(page, 'Cetak kartu (20)');
  const pdf = await pagesOf(page);
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(20);
  for (const [, width, height] of pdf.matchAll(/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)) {
    expect(Math.abs(Number(width) - (86 / 25.4) * 72)).toBeLessThan(1);
    expect(Math.abs(Number(height) - (54 / 25.4) * 72)).toBeLessThan(1);
  }
});

test('the layout is changed once for all, from whichever card is on the screen', async ({ page }) => {
  await button(page, 'Tambah teks').click();
  await field(page, 'Teks').fill('{nama}');
  await page.getByRole('radio', { name: 'Kiri', exact: true }).check();
  await field(page, 'Jarak dari kiri').fill('10');
  await tab(page, 'Data');
  await button(page, 'Tambah baris').click();
  await field(page, 'nama 1').fill('Al');
  // Enter goes on to the next row, and makes it.
  await field(page, 'nama 1').press('Enter');
  await expect(field(page, 'nama 2')).toBeFocused();
  await field(page, 'nama 2').fill('Muhammad Abdurrahman Farisi');

  await tab(page, 'Objek');
  const [left, width] = [field(page, 'Jarak dari kiri'), field(page, 'Lebar')];
  await expect(left).toHaveValue('10');
  // Up to the safe line, 3 mm before the edge.
  await expect.poll(async () => Number(await width.inputValue())).toBeCloseTo(72.6, 0);
  await expect(page.getByText(/hurufnya dikecilkan menjadi \d+%/)).toBeVisible();
  await left.fill('40');
  await expect(page.locator('.problems')).toContainText('({nama} terlalu panjang)');

  await button(page, 'Kartu sebelumnya').click();
  await expect(left).toHaveValue('40');
  const short = Number(await width.inputValue());
  expect(short).toBeLessThan(10);
  await left.fill('10');
  await button(page, 'Kartu berikutnya').click();
  await expect(left).toHaveValue('10');
  await expect(page.locator('.problems')).toHaveCount(0);

  // The table is undone like everything else.
  await tab(page, 'Data');
  await button(page, 'Kosongkan tabel').click();
  await expect(page.getByText(/^Belum ada data/)).toBeVisible();
  await expect(page.locator('.problems')).toContainText('tabel datanya masih kosong');
  await button(page, 'Urungkan').click();
  await expect(field(page, 'nama 2')).toHaveValue(/^Muhammad/);
});

test('a table is opened from CSV, changed in place, saved and opened again', async ({ page }) => {
  await tab(page, 'Data');
  // As an older Excel in Indonesia writes it, not in UTF-8.
  await open(
    page,
    'csv-file',
    'data.csv',
    Buffer.from('nama;kota\n"André; S.Kom";Bogor\nSiti;Depok', 'latin1'),
  );
  await expect(field(page, 'nama 1')).toHaveValue('André; S.Kom');
  await pasteIn(page, 'kota 1', 'Bandung\nMalang');
  await expect(field(page, 'kota 2')).toHaveValue('Malang');
  // One word is pasted like anywhere else, so it stays with the browser.
  await pasteIn(page, 'kota 1', 'Solo');
  await expect(field(page, 'kota 1')).toHaveValue('Bandung');

  await button(page, '{kota}').click();
  await field(page, 'Teks').fill('No {no} - {kota}');
  await tab(page, 'Data');
  await field(page, 'Nomor pertama').fill('9');
  await field(page, 'Nama kolom kota').fill('cabang');
  await field(page, 'Nama kolom kota').press('Enter');
  await expect(row(page, 'No \\{no\\} - \\{cabang\\}')).toBeVisible();
  await field(page, 'nama 1').click();
  await page.getByTestId('row-photo-file').setInputFiles(await photo(page, 'x.jpg', '#ff0000'));
  await expect(button(page, 'Ganti foto André; S.Kom')).toBeVisible();

  const saved = await save(page);
  const project = JSON.parse(saved.toString());
  expect(project.data).toMatchObject({ columns: ['nama', 'cabang'], firstNumber: 9, digits: 3 });
  // Much smaller than what was opened, and without where it was made.
  expect(project.data.rows[0].photo.data.length).toBeLessThan(30_000);
  await button(page, 'Baru').click();
  await page.getByRole('menuitem', { name: 'Kartu untuk dicetak' }).click();
  await expect(page.getByText(/^Belum ada data/)).toHaveCount(0);
  await page
    .getByTestId('project-file')
    .setInputFiles({ name: 'k.annasik', mimeType: 'application/json', buffer: saved });
  await tab(page, 'Data');
  await expect(field(page, 'cabang 2')).toHaveValue('Malang');
  await page.waitForTimeout(700);
  await page.reload();
  await tab(page, 'Data');
  await expect(button(page, 'Ganti foto André; S.Kom')).toBeVisible();
});

test('a photo is moved in its frame for one person only', async ({ page }) => {
  await tab(page, 'Data');
  await open(page, 'csv-file', 'data.csv', 'nama\nBudi\nSiti');
  await page
    .getByTestId('photo-files')
    .setInputFiles([await photo(page, 'budi.jpg', '#ff0000'), await photo(page, 'siti.jpg', '#0000ff')]);
  await expect(page.getByRole('status')).toHaveText('2 foto dipasang.');
  await button(page, 'Foto').click();
  await field(page, 'Perbesar gambar').fill('3');
  await expect(page.getByText('Letak ini hanya berlaku untuk Budi.')).toBeVisible();
  await button(page, 'Kartu berikutnya').click();
  await expect(field(page, 'Perbesar gambar')).toHaveValue('1');
  await button(page, 'Kartu sebelumnya').click();
  await expect(field(page, 'Perbesar gambar')).toHaveValue('3');
});
