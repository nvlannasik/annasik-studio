import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const show = (page: Page, name: 'Bahan' | 'Mesin 3D' | 'Kaos') =>
  page.getByRole('group', { name: 'Tampilan' }).getByRole('radio', { name }).check();
const shirt = (page: Page) => page.getByRole('img', { name: 'Desain di kaos' });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

/** 100 mm wide, red on the left and green on the right. */
const FLAG = `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="80mm" viewBox="0 0 100 80">
<path d="M0 0h50v80h-50z" fill="#e02020"/><path d="M50 0h50v80h-50z" fill="#20c040"/></svg>`;
async function openFlag(page: Page) {
  await page
    .getByTestId('file')
    .setInputFiles({ name: 'bendera.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(FLAG) });
  await expect(field(page, 'Lebar')).toHaveValue('10');
}
/** Where the red and the green are on the picture, and the color of the shirt below the print. */
const look = (page: Page) =>
  shirt(page).evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
    const box = () => ({ left: width, right: 0, top: height, bottom: 0 });
    const [red, green] = [box(), box()];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const [r, g, b] = data.subarray((y * width + x) * 4) as unknown as [number, number, number];
        const found =
          r > 90 && g < r / 2 && b < r / 2 ? red : g > 70 && r < g / 2 && b < g * 0.7 ? green : null;
        if (!found) continue;
        found.left = Math.min(found.left, x);
        found.right = Math.max(found.right, x);
        found.top = Math.min(found.top, y);
        found.bottom = Math.max(found.bottom, y);
      }
    const at = (Math.round(height * 0.8) * width + Math.round(width / 2)) * 4;
    return { width, height, red, green, cloth: [...data.subarray(at, at + 3)] };
  });
const isPrinted = async (page: Page) => {
  const { red } = await look(page);
  return red.right > red.left;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the design is on the shirt in its real size, below the collar, and not mirrored', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  const { width, height, red, green } = await look(page);
  // The shirt is 56 cm wide, from 13.88% to 84.61% of the picture.
  const perMm = (0.7073 * width) / 560;
  expect(red.right).toBeLessThan(green.left + 6);
  expect((green.right - red.left) / perMm).toBeGreaterThan(98);
  expect((green.right - red.left) / perMm).toBeLessThan(102);
  expect((red.top - 0.153 * height) / perMm).toBeGreaterThan(78);
  expect((red.top - 0.153 * height) / perMm).toBeLessThan(82);
  // Also when it is mirrored for the machine.
  await show(page, 'Bahan');
  await page.getByRole('tab', { name: 'Bahan' }).click();
  await page.getByLabel('Cermin seluruh desain').check();
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  await page.waitForTimeout(500);
  const again = await look(page);
  expect(again.red.right).toBeLessThan(again.green.left + 6);
});

test('nothing can be cut from the shirt, and the other views stay as they were', async ({ page }) => {
  await openFlag(page);
  await expect(button(page, 'Potong sekarang')).toBeVisible();
  await show(page, 'Kaos');
  await expect(button(page, 'Potong sekarang')).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Kaos' })).toHaveAttribute('data-state', 'active');
  await show(page, 'Bahan');
  await expect(button(page, 'Potong sekarang')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Kaos' })).toHaveCount(0);
  await expect(field(page, 'Lebar')).toHaveValue('10');
});

test('dragging moves the print, the arrows move it by 1 mm, and it can go back to the middle', async ({
  page,
}) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  const { width, red, green } = await look(page);
  const box = (await shirt(page).boundingBox())!;
  const k = box.width / width;
  const [x, y] = [box.x + red.right * k, box.y + ((green.top + green.bottom) / 2) * k];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 30, { steps: 5 });
  await page.mouse.up();
  const perMm = (0.7073 * box.width) / 560;
  expect(Number(await field(page, 'Dari tengah').inputValue()) * 10).toBeCloseTo(40 / perMm, -1);
  expect(Number(await field(page, 'Dari kerah').inputValue()) * 10).toBeCloseTo(80 + 30 / perMm, -1);
  expect((await look(page)).red.left).toBeGreaterThan(red.left + 30 / k);

  await button(page, 'Ke tengah kaos').click();
  await expect(field(page, 'Dari tengah')).toHaveValue('0');
  await shirt(page).click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(field(page, 'Dari tengah')).toHaveValue('0.1');
  // Delete is for objects, and none is chosen here.
  await page.keyboard.press('Delete');
  await expect.poll(() => isPrinted(page)).toBe(true);
});

test('the shirt takes another color and width, and remembers them', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  const before = await look(page);
  expect(Math.max(...before.cloth)).toBeLessThan(60);
  await page.getByRole('radio', { name: 'putih' }).check();
  await expect.poll(async () => Math.min(...(await look(page)).cloth)).toBeGreaterThan(170);
  // A wider shirt makes the same print look smaller.
  await field(page, 'Lebar kaos').fill('70');
  await expect
    .poll(async () => {
      const { red, green } = await look(page);
      return (green.right - red.left) / (before.green.right - before.red.left);
    })
    .toBeCloseTo(56 / 70, 1);
  await page.waitForTimeout(600);
  await page.reload();
  await show(page, 'Kaos');
  await expect(field(page, 'Lebar kaos')).toHaveValue('70');
  await expect(page.getByRole('radio', { name: 'putih' })).toBeChecked();
});

/** 100 mm wide, white on the left and red on the right. */
const HALF_WHITE = FLAG.replace('#e02020', '#ffffff').replace('#20c040', '#e02020');
test('the shirt shows through transfer paper for light fabric, and not through the other', async ({
  page,
}) => {
  await page
    .getByTestId('file')
    .setInputFiles({ name: 'a.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(HALF_WHITE) });
  await expect(field(page, 'Lebar')).toHaveValue('10');
  const choose = async (paper: string) => {
    await show(page, 'Bahan');
    await page.getByRole('tab', { name: 'Bahan' }).click();
    await page.getByLabel('Jenis bahan').selectOption(paper);
    await show(page, 'Kaos');
  };
  /** The middle of each half of the print, which starts 80 mm below the collar. */
  const halves = (left: number, right: number, collar: number) =>
    shirt(page).evaluate(
      (element, [left, right, collar]) => {
        const canvas = element as HTMLCanvasElement;
        const perMm = ((right! - left!) * canvas.width) / 560;
        return [-25, 25].map((mm) => {
          const x = ((left! + right!) / 2) * canvas.width + mm * perMm;
          const y = collar! * canvas.height + 120 * perMm;
          return [...canvas.getContext('2d')!.getImageData(x, y, 1, 1).data.subarray(0, 3)];
        });
      },
      [left, right, collar],
    );
  const builtIn = () => halves(0.1388, 0.8461, 0.153);
  const warning = page.getByText('Di kaos ini warnanya akan kusam');

  await choose('Kertas transfer, kain gelap');
  await page.getByRole('radio', { name: 'biru' }).check();
  await expect.poll(async () => Math.min(...(await builtIn())[0]!)).toBeGreaterThan(190);
  await expect(warning).toBeHidden();
  await choose('Kertas transfer, kain terang');
  await expect(warning).toBeVisible();
  // #1f2f4f, and nearly no red is left of the red.
  await expect.poll(async () => Math.max(...(await builtIn())[0]!)).toBeLessThan(110);
  await expect.poll(async () => Math.max(...(await builtIn())[1]!)).toBeLessThan(70);
  await page.getByRole('radio', { name: 'jingga' }).check();
  await expect(warning).toBeHidden();
  await expect(page.getByText('Putih di desain terlihat sebagai warna kaos')).toBeVisible();
  await expect
    .poll(async () => {
      const [r, , b] = (await builtIn())[0]!;
      return r! > 170 && b! < 165;
    })
    .toBe(true);

  // The same in 3D: what is as good as white is gone.
  const white3d = () =>
    shirt(page).evaluate((element) => {
      const { width, height } = element as HTMLCanvasElement;
      const g = new OffscreenCanvas(width, height).getContext('2d')!;
      g.drawImage(element as HTMLCanvasElement, 0, 0);
      const { data } = g.getImageData(0, 0, width, height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (Math.min(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!) > 175) count++;
      return count / (width * height);
    });
  await page.getByLabel('Putar 3D').check();
  await page.getByLabel('Cahaya jendela').uncheck();
  await expect.poll(async () => (await look3d(page)).red).toBeGreaterThan(0.002);
  expect(await white3d()).toBeLessThan(0.0005);
  await choose('Kertas transfer, kain gelap');
  await expect.poll(white3d).toBeGreaterThan(0.002);
  await page.getByLabel('Putar 3D').uncheck();

  // A photo of one's own has a color that the app does not know.
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [400, 500];
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#80c0ff';
    g.fillRect(0, 0, 400, 500);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page
    .getByTestId('shirt-file')
    .setInputFiles({ name: 'kaosku.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
  await expect.poll(async () => (await look(page)).width).toBe(400);
  await expect.poll(async () => (await halves(0.25, 0.75, 0.2))[0]![0]).toBeGreaterThan(220);
  await choose('Kertas transfer, kain terang');
  await expect.poll(async () => (await halves(0.25, 0.75, 0.2))[0]![0]).toBeLessThan(132);
  // The blue of the shirt, except for what the JPG changes.
  expect((await halves(0.25, 0.75, 0.2))[0]![2]).toBeGreaterThan(250);
});

test('an oversize shirt has another shape, and the design keeps its real size', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  await page.getByRole('radio', { name: 'Oversize' }).check();
  // Still 56 cm, but a wider part of the picture: 1.25 times the cloth, shown at 84%.
  const size = async () => {
    const { width, red, green } = await look(page);
    const perMm = (0.7073 * 1.25 * 0.84 * width) / 560;
    return [(green.right - red.left) / perMm, (red.bottom - red.top) / perMm] as const;
  };
  await expect.poll(async () => Math.abs((await size())[0] - 100)).toBeLessThan(2);
  expect(Math.abs((await size())[1] - 80)).toBeLessThan(2);

  // The same on the one that turns.
  await page.getByLabel('Putar 3D').check();
  await expect.poll(async () => (await look3d(page)).red).toBeGreaterThan(0.002);
  await page.getByLabel('Cahaya jendela').uncheck();
  await button(page, 'Dari depan').click();
  const wide = await look3d(page);
  expect(wide.red / wide.green).toBeCloseTo(1, 0);
  await page.getByRole('radio', { name: 'Slim fit' }).check();
  await expect.poll(async () => wide.red / (await look3d(page)).red).toBeCloseTo((1.25 * 0.84) ** 2, 1);

  // It is remembered, also for the next design.
  await page.getByRole('radio', { name: 'Oversize' }).check();
  await page.waitForTimeout(600);
  await page.reload();
  await show(page, 'Kaos');
  await expect(page.getByRole('radio', { name: 'Oversize' })).toBeChecked();
});

test('a color that is not cut is the shirt itself', async ({ page }) => {
  await openFlag(page);
  await page.getByRole('tab', { name: 'Bahan' }).click();
  await page.getByLabel('Jenis bahan').selectOption('Polyflex');
  await page.getByLabel('Pecah desain per warna').check();
  await button(page, 'Jangan potong 1 (hijau)').click();
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  const { red, green } = await look(page);
  expect(red.right).toBeGreaterThan(red.left);
  expect(green.right).toBe(0);
});

test('a photo of an own shirt keeps its color, and its lines set the size', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  // 400 px wide, with a blue shirt from 100 to 300.
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [400, 500];
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ddd';
    g.fillRect(0, 0, 400, 500);
    g.fillStyle = '#3040a0';
    g.fillRect(100, 50, 200, 400);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page
    .getByTestId('shirt-file')
    .setInputFiles({ name: 'kaosku.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
  await expect(field(page, 'Sisi kiri')).toHaveValue('25');
  await expect(page.getByLabel('Warna lain')).toHaveCount(0);
  await expect.poll(async () => (await look(page)).width).toBe(400);
  const { red, green, cloth } = await look(page);
  expect(cloth[2]).toBeGreaterThan(140);
  expect(green.right - red.left).toBeGreaterThan((200 / 560) * 100 - 3);
  expect(green.right - red.left).toBeLessThan((200 / 560) * 100 + 3);

  const box = (await shirt(page).boundingBox())!;
  const y = box.y + box.height * 0.8;
  await page.mouse.move(box.x + box.width * 0.75, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.65, y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Number(await field(page, 'Sisi kanan').inputValue())).toBeCloseTo(65, 0);

  await page.waitForTimeout(600);
  await page.reload();
  await show(page, 'Kaos');
  await expect.poll(async () => (await look(page)).width).toBe(400);
  await button(page, 'Kaos bawaan').click();
  await expect.poll(async () => (await look(page)).width).toBe(1600);
});

test('the picture is saved as it is on the screen', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  const waiting = page.waitForEvent('download');
  await button(page, 'Simpan gambar kaos').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('bendera kaos.jpg');
  const bytes = readFileSync(await download.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  expect(bytes.length).toBeGreaterThan(50_000);
});

/** Which part of the 3D picture is red, is green, and is shirt, and where the red is. */
const look3d = (page: Page) =>
  shirt(page).evaluate((element) => {
    const { width, height } = element as HTMLCanvasElement;
    const copy = new OffscreenCanvas(width, height);
    const g = copy.getContext('2d')!;
    g.drawImage(element as HTMLCanvasElement, 0, 0);
    const { data } = g.getImageData(0, 0, width, height);
    let [red, green, solid, x, y] = [0, 0, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const [r, gr, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
      if (a > 200) solid++;
      if (r > 90 && gr < r / 2 && b < r / 2) {
        red++;
        x += (i / 4) % width;
        y += Math.floor(i / 4 / width);
      } else if (gr > 70 && r < gr / 2 && b < gr * 0.7) green++;
    }
    const all = width * height;
    return {
      red: red / all,
      green: green / all,
      solid: solid / all,
      x: x / red / width,
      y: y / red / height,
    };
  });

test('the shirt can be turned, and the print is only on its front', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await page.getByLabel('Putar 3D').check();
  await expect.poll(async () => (await look3d(page)).red).toBeGreaterThan(0.002);
  // With light from a window there is something behind the shirt.
  await expect(page.getByLabel('Cahaya jendela')).toBeChecked();
  expect((await look3d(page)).solid).toBe(1);
  await page.getByLabel('Cahaya jendela').uncheck();
  await button(page, 'Dari depan').click();
  const front = await look3d(page);
  expect(front.solid).toBeGreaterThan(0.15);
  expect(front.red / front.green).toBeGreaterThan(0.8);
  expect(front.red / front.green).toBeLessThan(1.25);

  // A quarter turn with the mouse: only the side is seen, and it is narrower.
  const box = (await shirt(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 180, y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await look3d(page)).solid).toBeLessThan(front.solid * 0.75);

  await button(page, 'Dari belakang').click();
  await expect.poll(async () => (await look3d(page)).red).toBe(0);
  expect((await look3d(page)).solid).toBeCloseTo(front.solid, 1);

  // A wider shirt makes the same print look smaller.
  await button(page, 'Dari depan').click();
  await field(page, 'Lebar kaos').fill('80');
  await expect.poll(async () => (await look3d(page)).red / front.red).toBeCloseTo((56 / 80) ** 2, 1);
  await field(page, 'Lebar kaos').fill('56');

  // On the print, dragging moves it.
  await expect.poll(async () => (await look3d(page)).red / front.red).toBeCloseTo(1, 1);
  const [printX, printY] = [box.x + front.x * box.width, box.y + front.y * box.height];
  await page.mouse.move(printX, printY);
  await page.mouse.down();
  await page.mouse.move(printX + 60, printY + 40, { steps: 6 });
  await page.mouse.up();
  const moved = async (name: string) => Number(await field(page, name).inputValue());
  expect(await moved('Dari tengah')).toBeGreaterThan(3);
  expect(await moved('Dari kerah')).toBeGreaterThan(10);
  expect((await look3d(page)).solid).toBeCloseTo(front.solid, 2);
  await page.getByLabel('Putar 3D').uncheck();
  await expect.poll(() => isPrinted(page)).toBe(true);
});

test('without WebGL the shirt stays a photo', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      return type.startsWith('webgl') ? null : original.call(this, type as '2d', ...(rest as []));
    } as typeof original;
  });
  await page.reload();
  await openFlag(page);
  await show(page, 'Kaos');
  await page.getByLabel('Putar 3D').click();
  await expect(page.getByText('WebGL mati')).toBeVisible();
  await expect(page.getByLabel('Putar 3D')).not.toBeChecked();
  await expect.poll(() => isPrinted(page)).toBe(true);
});

test('text without a color says why it cannot be seen', async ({ page }) => {
  await button(page, 'Tambah teks').click();
  await show(page, 'Kaos');
  await expect(page.getByText('Beri warna pada objek di tab Objek')).toBeVisible();
});

test('the colors of an SVG can be changed one by one', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  await page.getByRole('tab', { name: 'Objek' }).click();
  const colors = page.getByRole('group', { name: 'Warna di gambar' });
  await expect(colors.getByLabel('Merah', { exact: true })).toHaveValue('#e02020');
  await expect(colors.getByLabel('Hijau', { exact: true })).toHaveValue('#20c040');
  const length = await field(page, 'Lebar').inputValue();

  await colors.getByLabel('Merah', { exact: true }).fill('#2040e0');
  await expect.poll(() => isPrinted(page)).toBe(false);
  const { green } = await look(page);
  expect(green.right).toBeGreaterThan(green.left);
  await expect(field(page, 'Lebar')).toHaveValue(length);

  // Still there after the page is loaded again.
  await page.waitForTimeout(600);
  await page.reload();
  await button(page, 'bendera.svg').click();
  await expect(colors.getByLabel('Merah', { exact: true })).toHaveValue('#2040e0');
  await button(page, 'Kembalikan warna merah').click();
  await expect(colors.getByLabel('Merah', { exact: true })).toHaveValue('#e02020');
  await expect(button(page, 'Kembalikan warna merah')).toHaveCount(0);
  await button(page, 'Urungkan').click();
  await expect(colors.getByLabel('Merah', { exact: true })).toHaveValue('#2040e0');
});

test('the colors of an image can be changed too, and are split like that', async ({ page }) => {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 400;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#e02020';
    g.fillRect(50, 50, 300, 300);
    g.fillStyle = '#20c040';
    g.fillRect(150, 150, 100, 100);
    return canvas.toDataURL().split(',')[1]!;
  });
  await page
    .getByTestId('file')
    .setInputFiles({ name: 'kotak.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const colors = page.getByRole('group', { name: 'Warna di gambar' });
  await colors.getByLabel('Hijau', { exact: true }).fill('#e02020');
  await page.getByRole('tab', { name: 'Bahan' }).click();
  await field(page, 'Jenis bahan').selectOption('Polyflex');
  await field(page, 'Pecah desain per warna').check();
  // Both are the same material now, so there is one layer.
  const layers = page.getByRole('radiogroup', { name: 'Lapisan warna' }).getByRole('radio');
  await expect(layers).toHaveCount(1);
  await expect(layers).toHaveAccessibleName(/merah/);
});

test('an object goes on the back, with a place of its own', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(true);
  const front = page.getByRole('radio', { name: 'Depan', exact: true });
  const back = page.getByRole('radio', { name: 'Belakang', exact: true });
  await expect(front).toBeChecked();
  const length = await field(page, 'Lebar kaos').inputValue();

  // The other side is shown at once, with its collar higher up.
  await button(page, 'Pindahkan ke belakang kaos').click();
  await expect(back).toBeChecked();
  await expect
    .poll(async () => {
      const { red, height } = await look(page);
      return red.right > red.left && red.top / height;
    })
    .toBeCloseTo(0.182, 2);
  const { width, height, red, green } = await look(page);
  const perMm = (0.7073 * width) / 560;
  expect(red.right).toBeLessThan(green.left + 6);
  expect((green.right - red.left) / perMm).toBeGreaterThan(98);
  expect((green.right - red.left) / perMm).toBeLessThan(102);
  expect((red.top - 0.0836 * height) / perMm).toBeGreaterThan(78);
  expect((red.top - 0.0836 * height) / perMm).toBeLessThan(82);

  // What is added now goes there too, and moving it leaves the front alone.
  await field(page, 'Dari kerah').fill('20');
  await front.check();
  await expect.poll(() => isPrinted(page)).toBe(false);
  await expect(page.getByText('Belum ada desain di depan.')).toBeVisible();
  await expect(field(page, 'Dari kerah')).toHaveValue('8');
  await expect(field(page, 'Lebar kaos')).toHaveValue(length);

  await page.getByLabel('Putar 3D').check();
  await button(page, 'Dari depan').click();
  await expect(shirt(page)).toHaveAttribute('data-ready', 'true');
  expect((await look3d(page)).red).toBeLessThan(0.0005);
  await button(page, 'Dari belakang').click();
  await expect.poll(async () => (await look3d(page)).red).toBeGreaterThan(0.002);
  await expect(back).toBeChecked();
  await expect(field(page, 'Dari kerah')).toHaveValue('20');
  // Dragged there it follows the pointer: to the right is to the right.
  const box = (await shirt(page).boundingBox())!;
  const at = await look3d(page);
  const from = [box.x + at.x * box.width, box.y + at.y * box.height] as const;
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 30, from[1], { steps: 4 });
  await page.mouse.up();
  expect(Number(await field(page, 'Dari tengah').inputValue())).toBeGreaterThan(1);
  await expect.poll(async () => (await look3d(page)).x).toBeGreaterThan(at.x);

  await page.waitForTimeout(600);
  await page.reload();
  await show(page, 'Kaos');
  await expect.poll(() => isPrinted(page)).toBe(false);
  await back.check();
  await expect.poll(() => isPrinted(page)).toBe(true);
  await button(page, 'Pindahkan ke depan kaos').click();
  await expect(front).toBeChecked();
  await expect.poll(() => isPrinted(page)).toBe(true);
});

test('split into colors, each side shows only what is on it', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await page.getByRole('radio', { name: 'Belakang', exact: true }).check();
  // Added while the back is on the screen, so that is where it belongs.
  const square =
    '<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60"><path d="M0 0h60v60h-60z" fill="#20c040"/></svg>';
  await page
    .getByTestId('file')
    .setInputFiles({ name: 'punggung.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(square) });
  await expect.poll(async () => (await look(page)).green.right).toBeGreaterThan(0);
  expect(await isPrinted(page)).toBe(false);

  await page.getByRole('tab', { name: 'Bahan' }).click();
  await field(page, 'Jenis bahan').selectOption('Polyflex');
  await field(page, 'Pecah desain per warna').check();
  await page.getByRole('tab', { name: 'Kaos' }).click();
  await expect.poll(async () => (await look(page)).green.right, { timeout: 15000 }).toBeGreaterThan(0);
  const behind = await look(page);
  const perMm = (0.7073 * behind.width) / 560;
  expect(behind.red.right).toBe(0);
  expect((behind.green.right - behind.green.left) / perMm).toBeGreaterThan(57);
  expect((behind.green.right - behind.green.left) / perMm).toBeLessThan(63);
  await page.getByRole('radio', { name: 'Depan', exact: true }).check();
  await expect.poll(() => isPrinted(page)).toBe(true);
  const { red, green } = await look(page);
  expect((green.right - red.left) / perMm).toBeGreaterThan(97);
  expect((green.right - red.left) / perMm).toBeLessThan(103);
});

test('making the video of the turning shirt can be cancelled', async ({ page }) => {
  await openFlag(page);
  await show(page, 'Kaos');
  await expect(button(page, 'Simpan video berputar')).toBeHidden();
  await page.getByLabel('Putar 3D').check();
  await expect.poll(async () => (await look3d(page)).red).toBeGreaterThan(0.002);

  let files = 0;
  page.on('download', () => files++);
  await button(page, 'Simpan video berputar').click();
  await expect(button(page, 'Simpan gambar kaos')).toBeHidden();
  await button(page, 'Batalkan video').click();
  await expect(button(page, 'Simpan video berputar')).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Video dibatalkan');
  expect(files).toBe(0);
  // The shirt can be turned again.
  await expect(shirt(page)).not.toHaveAttribute('width', '1080');
});

test('the turning shirt is saved as a video', async ({ page }) => {
  // It draws 240 large pictures. The computers of GitHub have no graphics card and were not done after 4 minutes.
  test.skip(!!process.env.CI, 'needs a graphics card');
  await openFlag(page);
  await show(page, 'Kaos');
  await page.getByLabel('Putar 3D').check();
  await expect.poll(async () => (await look3d(page)).red).toBeGreaterThan(0.002);

  const waiting = page.waitForEvent('download');
  await button(page, 'Simpan video berputar').click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('bendera kaos.mp4');
  await expect(page.getByRole('status')).toContainText('Video kaos disimpan');
  // The app itself may not play any video.
  const player = await page.context().newPage();
  const video = await player.evaluate(
    async (base64) => {
      const element = document.createElement('video');
      element.muted = true;
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      element.src = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
      const canvas = document.createElement('canvas');
      const g = canvas.getContext('2d', { willReadFrequently: true })!;
      /** How much is red, a while after the start. */
      const redAt = async (seconds: number) => {
        element.currentTime = seconds;
        await new Promise((resolve) => element.addEventListener('seeked', resolve, { once: true }));
        g.drawImage(element, 0, 0);
        const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
        let red = 0;
        for (let i = 0; i < data.length; i += 4)
          if (data[i]! > 90 && data[i + 1]! < data[i]! / 2 && data[i + 2]! < data[i]! / 2) red++;
        return red / (canvas.width * canvas.height);
      };
      await new Promise((resolve, reject) => {
        element.onloadeddata = resolve;
        element.onerror = () => reject(new Error(element.error?.message));
      });
      const { videoWidth: width, videoHeight: height, duration } = element;
      Object.assign(canvas, { width, height });
      return { width, height, duration, front: await redAt(0.3), back: await redAt(4) };
    },
    readFileSync(await download.path()).toString('base64'),
  );
  await player.close();
  expect(video).toMatchObject({ width: 1080, height: 1350 });
  // No frame is lost, also on a slow computer.
  expect(video.duration).toBeCloseTo(8, 1);
  expect(video.front).toBeGreaterThan(0.003);
  expect(video.back).toBeLessThan(0.0005);
  // The shirt can be turned again.
  await expect(shirt(page)).not.toHaveAttribute('width', '1080');
});
