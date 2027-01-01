import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { button, field, file } from './cardPage';

/** Where the sign lies in the photo: left top, right top, right bottom, left bottom. */
const SIGN = [
  [200, 200],
  [1000, 300],
  [940, 800],
  [140, 700],
] as const;
/** An invented sign of 30 by 18 cm, seen aslant and in uneven light: blue, with a white band and a white dot. */
async function signPhoto(page: Page) {
  const base64 = await page.evaluate(
    ([a, b, , d]) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [1200, 900];
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#8a7a66';
      g.fillRect(0, 0, 1200, 900);
      g.save();
      // 300 by 180 units, where a unit is a mm.
      g.setTransform(
        (b![0] - a![0]) / 300,
        (b![1] - a![1]) / 300,
        (d![0] - a![0]) / 180,
        (d![1] - a![1]) / 180,
        ...a!,
      );
      g.fillStyle = '#24549c';
      g.fillRect(0, 0, 300, 180);
      g.fillStyle = '#f2f2ee';
      g.fillRect(30, 20, 240, 40);
      g.beginPath();
      g.arc(150, 120, 35, 0, 7);
      g.fill();
      g.fillStyle = '#24549c';
      g.fillRect(135, 105, 30, 30);
      g.restore();
      const light = g.createLinearGradient(0, 0, 1200, 300);
      light.addColorStop(0, '#0000');
      light.addColorStop(1, '#0006');
      g.fillStyle = light;
      g.fillRect(0, 0, 1200, 900);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
    },
    SIGN as unknown as [number, number][],
  );
  return { name: 'papan lama.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}
/** Black marker on paper, half of it in the shadow of a hand. */
async function paperPhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1000, 800];
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ece8de';
    g.fillRect(0, 0, 1000, 800);
    g.strokeStyle = '#23232a';
    g.lineWidth = 24;
    g.strokeRect(300, 250, 400, 300);
    const shade = g.createLinearGradient(470, 0, 530, 0);
    shade.addColorStop(0, '#0000');
    shade.addColorStop(1, '#0009');
    g.fillStyle = shade;
    g.fillRect(0, 0, 1000, 800);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
  return { name: 'gambar tangan.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}
const CORNERS = ['Pojok kiri atas', 'Pojok kanan atas', 'Pojok kanan bawah', 'Pojok kiri bawah'];
async function placeCorners(page: Page, width: number) {
  for (const [i, name] of CORNERS.entries()) {
    const image = (await page.locator('.frame image').boundingBox())!;
    const k = image.width / width;
    const from = (await button(page, name).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(image.x + SIGN[i]![0] * k, image.y + SIGN[i]![1] * k, { steps: 4 });
    await page.mouse.up();
  }
}
const openPhoto = async (page: Page, photo: Awaited<ReturnType<typeof signPhoto>>) => {
  await page.getByTestId('trace-file').setInputFiles(photo);
  await expect(page.getByRole('dialog', { name: 'Jiplak dari foto' })).toBeVisible();
  await expect(button(page, 'Lanjut')).toBeEnabled();
};
const traced = (page: Page) => page.getByRole('img', { name: 'Hasil jiplakan' });
const fills = (page: Page) =>
  traced(page)
    .locator('path')
    .evaluateAll((paths) => paths.map((path) => path.getAttribute('fill')));
/** Tracing takes some seconds, and more while other tests run beside it. */
const LONG = { timeout: 30_000 };
const expectFills = (page: Page) => expect.poll(() => fills(page), LONG);
const add = async (page: Page) => {
  await expect(button(page, 'Masukkan ke desain')).toBeEnabled(LONG);
  await button(page, 'Masukkan ke desain').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

test.describe.configure({ timeout: 90_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript({ path: file('reference/webusb-mock.js') });
  await page.addInitScript(() => {
    localStorage['jinka-studio'] ??= JSON.stringify({ displayUnit: 'mm' });
    window.print = () => document.body.setAttribute('data-printed', '');
  });
  await page.goto('/');
});

test('a slanted photo of a sign becomes a straight drawing in its colors and its real size', async ({
  page,
}) => {
  await openPhoto(page, await signPhoto(page));
  await placeCorners(page, 1200);
  await field(page, 'Lebar sebenarnya').fill('300');
  await field(page, 'Tinggi sebenarnya').fill('180');
  await button(page, 'Lanjut').click();
  // The sign, the band, the dot, and what is inside the dot.
  await expectFills(page).toHaveLength(4);
  const [sign, band, dot, inside] = await fills(page);
  expect([band, dot]).toEqual(['#ffffff', '#ffffff']);
  expect(inside).toBe(sign);
  // Blue as it is in good light: #24549c.
  const channels = [1, 3, 5].map((i) => Number.parseInt(sign!.slice(i, i + 2), 16));
  [0x24, 0x54, 0x9c].forEach((real, i) => {
    expect(Math.abs(channels[i]! - real)).toBeLessThan(25);
  });
  await field(page, `Ganti warna 2 (biru)`).fill('#0000ff');
  await expectFills(page).toEqual(['#0000ff', '#ffffff', '#ffffff', '#0000ff']);
  await add(page);

  await expect(page.getByRole('status')).toContainText('Jiplakan ditambahkan');
  // A sticker of more than one color is cut around, 2 mm outside.
  await expect(field(page, 'Garis yang dipotong')).toHaveValue('outline');
  await expect.poll(async () => Number(await field(page, 'Lebar').inputValue())).toBeCloseTo(304, 0);
  expect(Number(await field(page, 'Tinggi').inputValue())).toBeCloseTo(184, 0);

  const download = page.waitForEvent('download');
  await button(page, 'Unduh SVG').click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe('papan lama.svg');
  const svg = readFileSync(await saved.path(), 'utf8');
  expect(svg).toMatch(/width="300mm" height="180mm"/);
  const box = await page.evaluate((svg) => {
    const holder = document.createElement('div');
    holder.innerHTML = svg;
    document.body.append(holder);
    const boxes = [...holder.querySelectorAll('path')].map((path) => path.getBBox());
    holder.remove();
    return boxes.map(({ x, y, width, height }) => [x, y, width, height].map(Math.round));
  }, svg);
  const near = (found: number[], real: number[]) =>
    found.forEach((n, i) => {
      expect(Math.abs(n - real[i]!)).toBeLessThanOrEqual(1);
    });
  near(box[0]!, [0, 0, 300, 180]);
  near(box[1]!, [30, 20, 240, 40]);
  near(box[2]!, [115, 85, 70, 70]);
  near(box[3]!, [135, 105, 30, 30]);
});

test('a drawing on paper loses its shadow and its paper, and every line is cut', async ({ page }) => {
  await openPhoto(page, await paperPhoto(page));
  await button(page, 'Lanjut').click();
  await expect(page.getByLabel('Ratakan cahaya (gambar di kertas)')).toBeChecked(LONG);
  // Only the ink, and the paper inside it is a hole.
  await expectFills(page).toEqual(['#000000']);
  await expect(page.getByLabel('Warna 1 (putih)', { exact: true })).not.toBeChecked();
  await add(page);
  await expect(field(page, 'Garis yang dipotong')).toHaveValue('all');
  await expect.poll(async () => Number(await field(page, 'Lebar').inputValue())).toBeCloseTo(42.4, 0);
  expect(Number(await field(page, 'Tinggi').inputValue())).toBeCloseTo(32.4, 0);

  // It is what the machine gets: the outer and the inner line.
  const download = page.waitForEvent('download');
  await button(page, 'Unduh .plt').click();
  const plt = readFileSync(await (await download).path(), 'utf8');
  expect(plt.match(/PU\d+,\d+;PD/g)).toHaveLength(2);
});

test('colors can be left out, and every step can be undone', async ({ page }) => {
  await openPhoto(page, await signPhoto(page));
  await placeCorners(page, 1200);
  await button(page, 'Lanjut').click();
  await expectFills(page).toHaveLength(4);
  // Without the white only the blue is left, with holes.
  await page.getByLabel('Warna 1 (putih)', { exact: true }).uncheck();
  await expectFills(page).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+z');
  await expectFills(page).toHaveLength(4);
  await button(page, 'Kembali').click();
  const corner = button(page, CORNERS[0]!);
  const before = await corner.getAttribute('transform');
  await corner.focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => corner.getAttribute('transform')).not.toBe(before);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => corner.getAttribute('transform')).toBe(before);
  // Nothing of it reached the design behind.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await button(page, 'Batalkan').click();
  await expect(page.getByText('Jatuhkan SVG, PNG, atau JPG di sini')).toBeVisible();
});

test('corners that cross are refused with a reason', async ({ page }) => {
  await openPhoto(page, await signPhoto(page));
  const [from, to] = [CORNERS[0]!, CORNERS[1]!].map((name) => button(page, name));
  const [a, b] = [(await from!.boundingBox())!, (await to!.boundingBox())!];
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 100, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('alert')).toContainText('Pojoknya bersilangan');
  await expect(button(page, 'Lanjut')).toBeDisabled();
  await button(page, 'Pakai seluruh foto').click();
  await expect(button(page, 'Lanjut')).toBeEnabled();
});

test('a traced picture survives saving', async ({ page }) => {
  await openPhoto(page, await signPhoto(page));
  await placeCorners(page, 1200);
  await field(page, 'Tinggi sebenarnya').fill('60');
  await button(page, 'Lanjut').click();
  await expectFills(page).toHaveLength(4);
  await field(page, `Ganti warna 2 (biru)`).fill('#0000ff');
  await add(page);
  const saving = page.waitForEvent('download');
  await button(page, 'Simpan').click();
  const project = readFileSync(await (await saving).path());
  expect(JSON.parse(project.toString()).objects[0].drawing).toMatchObject({ width: 100, height: 60 });
  await page.reload();
  await page
    .getByTestId('project-file')
    .setInputFiles({ name: 'papan.annasik', mimeType: 'application/json', buffer: project });
  await expect(page.getByRole('status')).toContainText('Proyek dibuka');
  await expect(field(page, 'Garis yang dipotong')).toHaveValue('outline');
  // At no distance the line goes around the sign itself, and not through it.
  await field(page, 'Jarak garis tepi').fill('0');
  await expect.poll(async () => Number(await field(page, 'Lebar').inputValue())).toBeCloseTo(100, 0);
});

test('a photo that the phone took on its side stands upright', async ({ page }) => {
  const photo = await signPhoto(page);
  // What a phone writes: turn by 90 degrees to see it right.
  const exif = Buffer.from(`ffe1002245786966000049492a0008000000010012010300010000000600000000000000`, 'hex');
  const buffer = Buffer.concat([photo.buffer.subarray(0, 2), exif, photo.buffer.subarray(2)]);
  await openPhoto(page, { ...photo, buffer });
  const box = (await page.locator('.frame image').boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(900 / 1200, 1);
});

test('on a card it is a picture like any other', async ({ page }) => {
  await button(page, 'Buat kartu').click();
  await openPhoto(page, await paperPhoto(page));
  await button(page, 'Lanjut').click();
  await expectFills(page).toEqual(['#000000']);
  await add(page);
  await expect(page.getByRole('status')).toContainText('Gambar ditambahkan ke kartu');
  await expect(
    page.getByRole('navigation', { name: 'Isi desain' }).getByRole('button', { name: /^gambar tangan/ }),
  ).toBeVisible();

  // Its nodes can be changed there too.
  await button(page, 'Edit titik').click();
  await expect(page.locator('.shape')).not.toHaveCount(0);
  await page.locator('.shape').first().focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await button(page, 'Simpan perubahan').click();
  await expect(page.getByRole('status')).toContainText('Jiplakan diperbarui');
});

test('a picture that is in the design already can be traced', async ({ page }) => {
  await page.getByTestId('file').setInputFiles(await paperPhoto(page));
  await button(page, 'Jiplak gambar ini').click();
  await button(page, 'Lanjut').click();
  await expectFills(page).toEqual(['#000000']);
  await add(page);
  await expect(page.getByRole('navigation', { name: 'Isi desain' }).getByText('SVG')).toBeVisible();
});

test('something that is no photo is refused, and the room closes', async ({ page }) => {
  await page
    .getByTestId('trace-file')
    .setInputFiles({ name: 'rusak.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bukan foto') });
  await expect(page.getByRole('status')).toContainText('Gambar ini tidak bisa dibaca');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
