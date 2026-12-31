import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

const root = new URL('../../../', import.meta.url);
export const file = (path: string) => new URL(path, root).pathname;
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const tab = (page: Page, name: 'Objek' | 'Data' | 'Cetak' | 'Mesin') =>
  page.getByRole('tab', { name, exact: true }).click();
export const side = (page: Page, name: 'Depan' | 'Belakang') =>
  page.getByRole('radio', { name, exact: true }).check();
export const row = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Isi desain' }).getByRole('button', { name: new RegExp(`^${name}`) });
export const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

/** A new card, with a mock in place of the machine and of the print dialog. */
export async function openCard(page: Page) {
  await page.addInitScript({ path: file('reference/webusb-mock.js') });
  await page.addInitScript(() => {
    localStorage['jinka-studio'] ??= JSON.stringify({ displayUnit: 'mm' });
    window.print = () => document.body.setAttribute('data-printed', '');
  });
  await page.goto('/');
  await button(page, 'Buat kartu').click();
}

/** A picture without any plain background: red on the left, blue on the right, with noise over all of it. */
export async function busyPhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [400, 200];
    const g = canvas.getContext('2d')!;
    for (let y = 0; y < 200; y += 4)
      for (let x = 0; x < 400; x += 4) {
        const shade = 120 + ((x * 7 + y * 13) % 100);
        g.fillStyle = x < 200 ? `rgb(${shade + 30},0,0)` : `rgb(0,0,${shade + 30})`;
        g.fillRect(x, y, 4, 4);
      }
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1]!;
  });
  return { name: 'orang.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}
/** One color all over, as a photo of an invented person. */
export async function photo(page: Page, name: string, color: string) {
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
export async function print(page: Page, name: string) {
  await button(page, name).click();
  await expect(page.locator('body[data-printed]')).toBeAttached();
  await page.emulateMedia({ media: 'print' });
}
export async function closePrint(page: Page) {
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => {
    document.body.removeAttribute('data-printed');
    window.dispatchEvent(new Event('afterprint'));
  });
  await expect(page.locator('.print-sheet')).toHaveCount(0);
}
/** What the printer gets at places in mm from the left upper corner of the paper. */
export async function colorsAt(page: Page, places: [number, number][], card = 0) {
  const sheet = page.locator('.print-sheet svg').nth(card);
  const [width, height] = (await sheet.getAttribute('viewBox'))!.split(' ').slice(2).map(Number) as [
    number,
    number,
  ];
  // What is wider than the window would be missing.
  const k = Math.min(8, Math.floor(1400 / width));
  await sheet.evaluate(
    (svg, [w, h]) => {
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(h));
    },
    [width * k, height * k] as const,
  );
  const shot = (await sheet.screenshot()).toString('base64');
  return page.evaluate(
    async ({ shot, places, k }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [image.width, image.height];
      const g = canvas.getContext('2d')!;
      g.drawImage(image, 0, 0);
      return places.map(([x, y]) => {
        const [r, gr, b] = g.getImageData(x * k, y * k, 1, 1).data;
        const [red, green, blue] = [r! > 100, gr! > 100, b! > 100];
        return red && green && blue ? 'white' : red ? 'red' : blue ? 'blue' : green ? 'green' : 'black';
      });
    },
    { shot, places, k },
  );
}
export async function save(page: Page) {
  const download = page.waitForEvent('download');
  await button(page, 'Simpan').click();
  return readFileSync(await (await download).path());
}
