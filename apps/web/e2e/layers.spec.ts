import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

const root = new URL('../../../', import.meta.url);
const file = (path: string) => new URL(path, root).pathname;
type Mock = { o: string[] };
const received = (page: Page) => page.evaluate(() => (window as unknown as Mock).o.join(''));
const forget = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as Mock).o.length = 0;
  });
const tab = (page: Page, name: 'Objek' | 'Bahan' | 'Mesin') =>
  page.getByRole('tab', { name, exact: true }).click();
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const layers = (page: Page) => page.getByRole('radiogroup', { name: 'Lapisan warna' }).getByRole('radio');
const layer = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^\\d\\. ${name}`) });

/** 80 mm wide: a yellow face with a red hat over it, and black eyes 34 mm apart from edge to edge. */
const FACE = `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">
<circle cx="50" cy="55" r="40" fill="#fac81e"/><path d="M20 5h60v25h-60z" fill="#d73228"/>
<circle cx="38" cy="55" r="5" fill="#141419"/><circle cx="62" cy="55" r="5" fill="#141419"/></svg>`;

async function openFace(page: Page, svg = FACE) {
  await page
    .getByTestId('file')
    .setInputFiles({ name: 'muka.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
  await expect(page.getByLabel('Lebar', { exact: true })).toHaveValue('8');
}
async function split(page: Page, count = 3) {
  await tab(page, 'Bahan');
  await page.getByLabel('Jenis bahan').selectOption('Polyflex');
  await page.getByLabel('Cermin seluruh desain').check();
  await page.getByLabel('Pecah desain per warna').check();
  await expect(layers(page)).toHaveCount(count);
}
async function connect(page: Page) {
  await button(page, 'Hubungkan mesin').click();
  await expect(button(page, 'Putuskan')).toBeVisible();
}
async function cut(page: Page) {
  await forget(page);
  await button(page, 'Potong sekarang').click();
  await expect(page.getByRole('status')).toContainText('Semua data terkirim');
  return received(page);
}
/** Of what was cut, in mm: across and along. */
const sizeOf = (hpgl: string) =>
  [2, 1].map((i) => {
    const all = [...hpgl.matchAll(/PD(\d+),(\d+)/g)].map((m) => Number(m[i]) / 40);
    return Math.max(...all) - Math.min(...all);
  });
const shapesIn = (hpgl: string) => hpgl.match(/PU\d+,\d+;PD/g)?.length ?? 0;

test.beforeEach(async ({ page }) => {
  await page.addInitScript({ path: file('reference/webusb-mock.js') });
  await page.addInitScript(() => {
    localStorage['jinka-studio'] ??= JSON.stringify({ unitX: 40, unitY: 40, pacing: false });
  });
  await page.goto('/');
});

test('an SVG is cut one color at a time, and only the chosen one is sent', async ({ page }) => {
  await openFace(page);
  await split(page);
  await expect(layers(page).nth(0)).toHaveAccessibleName(/^1\. kuning/);
  await expect(layers(page).nth(1)).toHaveAccessibleName(/^2\. merah/);
  await expect(layers(page).nth(2)).toHaveAccessibleName(/^3\. hitam/);
  await expect(page.getByText('Pasang polyflex untuk lapisan 1 (kuning)')).toBeVisible();
  await connect(page);

  // The face, with a hole for each eye.
  const yellow = await cut(page);
  expect(shapesIn(yellow)).toBe(3);
  expect(Math.abs(sizeOf(yellow)[0]! - 80)).toBeLessThan(1.2);
  await expect(page.getByRole('status')).toContainText('merah');
  await expect(layer(page, 'kuning')).toHaveAccessibleName(/sudah dipotong/);
  // Never goes on by itself.
  await expect(layer(page, 'kuning')).toBeChecked();

  await layer(page, 'hitam').check();
  const black = await cut(page);
  expect(shapesIn(black)).toBe(2);
  // The eyes keep their distance, and lie at the start of the material.
  const [across, along] = sizeOf(black).sort((a, b) => b - a) as [number, number];
  expect(Math.abs(across - 34)).toBeLessThan(1.2);
  expect(Math.abs(along - 10)).toBeLessThan(1.2);
});

test('a PNG is split in the same way', async ({ page }) => {
  const png = await page.evaluate(async (svg) => {
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 500;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 500, 500);
    g.drawImage(image, 0, 0, 500, 500);
    return canvas.toDataURL().split(',')[1]!;
  }, FACE);
  await page
    .getByTestId('file')
    .setInputFiles({ name: 'muka.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByLabel('Lebar', { exact: true })).toHaveValue(/\d/);
  // The white around it is not a color of the design.
  await split(page);
  await expect(layer(page, 'kuning')).toBeVisible();
  await expect(layer(page, 'merah')).toBeVisible();
  await expect(layer(page, 'hitam')).toBeVisible();
});

test('many copies are packed for every color, and what does not fit waits for the next sheet', async ({
  page,
}) => {
  await openFace(page);
  await split(page);
  await page.getByLabel('Jumlah', { exact: true }).fill('10');
  await layer(page, 'hitam').check();
  await connect(page);
  // On a full roll the ten small pairs of eyes take little material.
  const all = await cut(page);
  expect(shapesIn(all)).toBe(20);
  expect(sizeOf(all)[1]).toBeLessThan(40);

  await page.getByLabel('Ukuran bahan').selectOption('A4 tegak');
  await layer(page, 'kuning').check();
  // Without what the hat covers a face is 66 mm high.
  await expect(page.getByText('Muat 6 di lembar ini. 4 sisanya di lembar berikutnya.')).toBeVisible();
  expect(shapesIn(await cut(page))).toBe(18);
  await expect(layer(page, 'kuning')).toHaveAccessibleName(/6 dari 10 sudah dipotong/);
  await expect(page.getByText('di lembar berikutnya.')).toBeHidden();
  expect(shapesIn(await cut(page))).toBe(12);
  await expect(layer(page, 'kuning')).toHaveAccessibleName(/sudah dipotong/);
  await expect(layer(page, 'kuning')).not.toHaveAccessibleName(/dari 10/);
});

test('the frame is the same around every layer', async ({ page }) => {
  await openFace(page);
  await split(page);
  await page.getByLabel('Bingkai pelurus').check();
  await expect(page.getByLabel('Kotak weeding')).toBeDisabled();
  await connect(page);
  const sizes = [];
  for (const name of ['kuning', 'merah', 'hitam']) {
    await layer(page, name).check();
    sizes.push(sizeOf(await cut(page)));
  }
  // 80 x 90 mm and 3 mm around it, with the blade offset. Lying down it takes less of the roll.
  for (const [across, along] of sizes as [number, number][]) {
    expect(Math.abs(across - 96)).toBeLessThan(1.5);
    expect(Math.abs(along - 86)).toBeLessThan(1.5);
  }
});

test('colors can be left out, reordered and joined, and come back with the project', async ({ page }) => {
  test.slow();
  await openFace(page);
  await split(page);
  await button(page, 'Jangan potong 1 (kuning)').click();
  await expect(layers(page)).toHaveCount(2);
  await expect(layers(page).nth(0)).toHaveAccessibleName(/^1\. merah/);
  await button(page, 'Turunkan 1 (merah)').click();
  await expect(layers(page).nth(0)).toHaveAccessibleName(/^1\. hitam/);

  const download = page.waitForEvent('download');
  await button(page, 'Simpan').click();
  const saved = readFileSync(await (await download).path());
  await button(page, 'Potong kuning').click();
  await expect(layers(page)).toHaveCount(3);
  await page.getByLabel('Jenis bahan').selectOption('Vinyl');
  await expect(page.getByLabel('Pecah desain per warna')).toBeHidden();
  await page
    .getByTestId('project-file')
    .setInputFiles({ name: 'a.annasik', mimeType: 'application/json', buffer: saved });
  await tab(page, 'Bahan');
  await expect(layers(page)).toHaveCount(2);
  await expect(layers(page).nth(0)).toHaveAccessibleName(/^1\. hitam/);

  await button(page, 'Potong kuning').click();
  await page.getByLabel('Jumlah warna').fill('2');
  // The colors are worked out anew, which takes over 5 s when all tests run on a busy computer.
  await expect(layers(page)).toHaveCount(2, { timeout: 20_000 });
});

test('while the design is edited nothing can be cut, and changes make the layers anew', async ({ page }) => {
  await openFace(page);
  await split(page);
  await connect(page);
  await cut(page);
  await expect(layer(page, 'kuning')).toHaveAccessibleName(/sudah dipotong/);
  await tab(page, 'Objek');
  await expect(button(page, 'Potong sekarang')).toBeDisabled();
  await page.getByLabel('Lebar', { exact: true }).fill('4');
  await button(page, 'Buka lapisan warna').click();
  await expect(layer(page, 'kuning')).not.toHaveAccessibleName(/sudah dipotong/);
  await expect(button(page, 'Potong sekarang')).toBeEnabled();
  expect(Math.abs(sizeOf(await cut(page))[0]! - 40)).toBeLessThan(1.2);
});

test('objects without a color are named', async ({ page }) => {
  await openFace(page);
  await button(page, 'Tambah teks').click();
  await split(page);
  await expect(page.getByText('Nama belum diberi warna')).toBeVisible();
  await tab(page, 'Objek');
  await page.getByLabel('Warna', { exact: true }).fill('#1e78c8');
  await tab(page, 'Bahan');
  await expect(layers(page)).toHaveCount(4);
  await expect(page.getByText('Nama belum diberi warna')).toBeHidden();
});

test('a layer lies the same way round as an ordinary cut, mirrored and turned', async ({ page }) => {
  /** The middle of the surface within its box, from 0 to 1. */
  const middleOf = (hpgl: string) => {
    const pts = [...hpgl.matchAll(/PD(\d+),(\d+)/g)].map((m) => [Number(m[2]), Number(m[1])] as const);
    let [sum, x, y] = [0, 0, 0];
    pts.forEach(([ax, ay], i) => {
      const [bx, by] = pts[(i + 1) % pts.length]!;
      const cross = ax * by - bx * ay;
      sum += cross / 2;
      x += ((ax + bx) * cross) / 6;
      y += ((ay + by) * cross) / 6;
    });
    return [x / sum, y / sum].map((middle, i) => {
      const all = pts.map((q) => q[i]!);
      return (middle - Math.min(...all)) / (Math.max(...all) - Math.min(...all));
    });
  };
  await page.getByTestId('file').setInputFiles({
    name: 'segitiga.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="40mm" viewBox="0 0 60 40"><path d="M0 0h60L0 40z" fill="#d73228"/></svg>',
    ),
  });
  await page.getByLabel('Sudut', { exact: true }).fill('20');
  await connect(page);
  await tab(page, 'Bahan');
  await page.getByLabel('Jenis bahan').selectOption('Polyflex');
  const seen: number[] = [];
  for (const isMirrored of [false, true]) {
    await page.getByLabel('Cermin seluruh desain').setChecked(isMirrored);
    await page.getByLabel('Pecah desain per warna').uncheck();
    const [x, y] = middleOf(await cut(page)) as [number, number];
    seen.push(x);
    await page.getByLabel('Pecah desain per warna').check();
    await expect(page.getByText('Pasang polyflex untuk lapisan')).toBeVisible();
    const layered = middleOf(await cut(page)) as [number, number];
    expect(Math.abs(layered[0] - x)).toBeLessThan(0.01);
    expect(Math.abs(layered[1] - y)).toBeLessThan(0.01);
  }
  // Otherwise this would prove nothing.
  expect(Math.abs(seen[0]! - seen[1]!)).toBeGreaterThan(0.1);
});

test('the 3D machine shows the layer that is cut', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openFace(page);
  await split(page);
  await page.getByRole('radio', { name: 'Mesin 3D' }).check();
  await expect(button(page, 'Dari depan')).toBeVisible();
  await layer(page, 'hitam').check();
  await expect(page.getByText('lapisan 3 (hitam)')).toBeVisible();
  expect(problems).toEqual([]);
});

test('two similar colors are joined by hand, cut at once, and can be taken apart again', async ({ page }) => {
  // The hat in a darker yellow, so it is a layer of its own at first.
  await openFace(page, FACE.replace('#d73228', '#e09a10'));
  await split(page);
  await connect(page);
  await button(page, 'Gabungkan 2 (jingga)').click();
  await page.getByRole('menuitem', { name: '1 (kuning)' }).click();
  await expect(layers(page)).toHaveCount(2);
  await expect(layers(page).nth(1)).toHaveAccessibleName(/^2\. hitam/);
  await expect(layer(page, 'kuning')).toBeChecked();
  await expect(button(page, 'Potong sekarang')).toBeEnabled();
  // Face and hat are one shape now, with a hole for each eye.
  const both = await cut(page);
  expect(shapesIn(both)).toBe(3);
  expect(sizeOf(both).map(Math.round).sort()).toEqual([80, 90]);

  // Comes back with the page, and one click undoes it.
  await page.waitForTimeout(600);
  await page.reload();
  await tab(page, 'Bahan');
  await expect(layers(page)).toHaveCount(2);
  await button(page, 'Pisahkan jingga').click();
  await expect(layers(page)).toHaveCount(3);
});

test('the cost counts the material of every color that is cut', async ({ page }) => {
  await openFace(page);
  await split(page);
  await page.getByText('Biaya dan harga jual').click();
  await page.getByLabel('Harga bahan per meter').fill('100000');
  const rows = page.locator('.cost tbody tr');
  await expect(rows).toHaveCount(3);
  await button(page, 'Jangan potong 3 (hitam)').click();
  await expect(rows).toHaveCount(2);
});
