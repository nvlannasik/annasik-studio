import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { button, file } from './cardPage';

/** Tracing and comparing fonts take some seconds, and more while other tests run beside it. */
const LONG = { timeout: 30_000 };
const POPPINS = 'apps/web/src/fonts/poppins/Poppins-Bold.ttf';
const WORDS = 'BUKA 24 JAM';

/** An invented sign of 100 by 60 mm: blue, with a white line of narrow letters and a white bar under it. */
async function signPhoto(page: Page, { hasBar = true, ground = '#24549c', ink = '#ffffff' } = {}) {
  const font = readFileSync(file(POPPINS)).toString('base64');
  const base64 = await page.evaluate(
    async ([font, words, hasBar, ground, ink]) => {
      const data = Uint8Array.from(atob(font), (c) => c.charCodeAt(0));
      document.fonts.add(await new FontFace('Sign', data.buffer).load());
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [1000, 600];
      const g = canvas.getContext('2d')!;
      g.fillStyle = ground;
      g.fillRect(0, 0, 1000, 600);
      g.fillStyle = ink;
      if (hasBar) g.fillRect(100, 400, 800, 80);
      g.font = '180px Sign';
      g.scale(0.7, 1);
      g.fillText(words, 100 / 0.7, 300);
      return canvas.toDataURL('image/png').split(',')[1]!;
    },
    [font, WORDS, hasBar, ground, ink] as const,
  );
  return { name: 'papan.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}
async function openEditor(page: Page, photo: Awaited<ReturnType<typeof signPhoto>>) {
  await page.getByTestId('trace-file').setInputFiles(photo);
  await expect(button(page, 'Lanjut')).toBeEnabled();
  await button(page, 'Lanjut').click();
  await expect(button(page, 'Rapikan')).toBeEnabled(LONG);
  await button(page, 'Rapikan').click();
  await expect(page.locator('.shape').first()).toBeVisible();
}
test.describe.configure({ timeout: 90_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript({ path: file('reference/webusb-mock.js') });
  await page.addInitScript(() => {
    localStorage['jinka-studio'] ??= JSON.stringify({ displayUnit: 'mm' });
  });
  await page.goto('/');
});
/** Where a place on the drawing, in mm, is on the screen. */
async function spot(page: Page, x: number, y: number) {
  return page
    .locator('.shapes > g')
    .first()
    .evaluate(
      (g, [x, y]) => {
        const at = new DOMPoint(x, y).matrixTransform((g as SVGGElement).getScreenCTM()!);
        return [at.x, at.y] as const;
      },
      [x, y] as const,
    );
}
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...(await spot(page, ...from)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(page, ...to)), { steps: 5 });
  await page.mouse.up();
}
const texts = (page: Page) => page.locator('[data-text]');
const others = (page: Page) => page.locator('.shape:not([data-text])');
const choice = (page: Page, name: string) => page.getByRole('radio', { name });
const undo = (page: Page) => page.keyboard.press('ControlOrMeta+z');
/** All letters of the line, with a box around them, and what they say. */
async function pickLine(page: Page, words = WORDS) {
  await drag(page, [3, 5], [98, 36]);
  await page.getByLabel('Tulisannya').fill(words);
}
async function replaceLine(page: Page, words = WORDS) {
  await pickLine(page, words);
  await button(page, 'Cari font yang mirip').click();
  await expect(texts(page)).toHaveCount(1, LONG);
}
/** What the texts cover, as [left, top, right, bottom] in mm on the drawing. */
const covered = (page: Page) =>
  texts(page).evaluateAll((all) => {
    const toMm = document.querySelector<SVGGElement>('.shapes > g')!.getScreenCTM()!.inverse();
    const ends = all.flatMap((path) => {
      const { x, y, width, height } = (path as SVGPathElement).getBBox();
      const m = toMm.multiply((path as SVGPathElement).getScreenCTM()!);
      return [new DOMPoint(x, y), new DOMPoint(x + width, y + height)].map((p) => p.matrixTransform(m));
    });
    const [x, y] = [ends.map((p) => p.x), ends.map((p) => p.y)];
    return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
  });
const expectNear = (a: number[], b: number[], most: number) =>
  expect(Math.max(...a.map((n, i) => Math.abs(n - b[i]!))), `${a} near ${b}`).toBeLessThan(most);
const loops = async (page: Page) => {
  const download = page.waitForEvent('download');
  await button(page, 'Unduh .plt').click();
  const text = readFileSync(await (await download).path(), 'utf8');
  return text.match(/PU\d+,\d+;(PD\d+,\d+;)+/g) ?? [];
};
/** How far each line reaches, as [low x, low y, high x, high y] in units of the machine. */
const reach = (all: string[]) => {
  const at = all.flatMap((loop) =>
    [...loop.matchAll(/(\d+),(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]),
  );
  const [x, y] = [at.map((p) => p[0]!), at.map((p) => p[1]!)];
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
};

test('a line of letters becomes text in the font it was made with, as large and in the same place', async ({
  page,
}) => {
  await openEditor(page, await signPhoto(page));
  const before = await others(page).count();
  await drag(page, [3, 5], [98, 36]);
  const letters = await page.locator('.picked:not(.under)').evaluateAll((all) =>
    all.map((path) => {
      const { x, y, width, height } = (path as SVGPathElement).getBBox();
      return [x, y, x + width, y + height];
    }),
  );
  const line = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...letters.map((box) => box[i]!)));
  await expect(button(page, 'Cari font yang mirip')).toBeDisabled();
  await page.getByLabel('Tulisannya').fill(`  ${WORDS} `);
  await page.getByLabel('Tulisannya').press('Enter');
  await expect(texts(page)).toHaveCount(1, LONG);
  // The sign and its bar are left.
  await expect(others(page)).toHaveCount(2);
  await expect(page.getByText('Jumlah bentuk: 2. Jumlah teks: 1.')).toBeVisible();
  await expect(texts(page)).toHaveAttribute('fill', '#ffffff');

  const found = page.getByRole('radiogroup', { name: 'Font yang paling mirip' }).getByRole('radio');
  await expect(found).toHaveCount(5);
  await expect(choice(page, 'Poppins Bold')).toBeChecked();
  await expect.poll(async () => (await covered(page))[2]).toBeGreaterThan(50);
  expectNear(await covered(page), line, 0.4);
  await expect(page.getByText('Tidak ada font yang benar-benar mirip')).toHaveCount(0);
  await expect(page.getByText('Font di komputer ini tidak ikut dicoba')).toBeVisible();

  // Another font is fitted to the same letters.
  const letter = (await texts(page).getAttribute('d'))!;
  await choice(page, 'Titan One').check();
  await expect(texts(page)).not.toHaveAttribute('d', letter);
  // Its J goes further down.
  expectNear((await covered(page)).slice(0, 3), line.slice(0, 3), 1);

  await page.getByLabel('Tulisannya').fill('BUKA 7 HARI');
  await expect(page.getByRole('button', { name: 'Teks BUKA 7 HARI' })).toBeVisible();
  await undo(page);
  await expect(page.getByRole('button', { name: `Teks ${WORDS}` })).toBeVisible();
  await undo(page);
  await expect(choice(page, 'Poppins Bold')).toBeChecked();
  await undo(page);
  await expect(texts(page)).toHaveCount(0);
  await expect(others(page)).toHaveCount(before);
});

test('a text is moved, painted and deleted like a shape', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await replaceLine(page);
  await expect.poll(async () => (await covered(page))[2]).toBeGreaterThan(50);
  const start = await covered(page);
  const moved = (x: number, y: number) => [start[0]! + x, start[1]! + y, start[2]! + x, start[3]! + y];
  await page.keyboard.press('Escape');
  await expect(page.getByText('Klik bentuk untuk memilihnya')).toBeVisible();

  // The stem of the B.
  const stem: [number, number] = [start[0]! + 1, start[3]! - 1];
  await drag(page, stem, [stem[0] + 2, stem[1] + 3]);
  expectNear(await covered(page), moved(2, 3), 0.1);
  await page.locator('.shapes').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(async () => Math.round((await covered(page))[0]! - start[0]!)).toBe(1);

  await page.getByRole('group', { name: 'Warna teks' }).getByRole('button', { name: '#24549c' }).click();
  await expect(texts(page)).toHaveAttribute('fill', '#24549c');
  await button(page, 'Hapus teks').click();
  await expect(texts(page)).toHaveCount(0);
  await undo(page);
  await expect(texts(page)).toHaveCount(1);
  // A shape and a text are not picked together.
  await texts(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Font yang paling mirip')).toBeVisible();
  const bar = await spot(page, 50, 44);
  await page.mouse.click(...bar);
  await expect(page.getByText('Bentuk yang dipilih: 1.')).toBeVisible();
  await expect(page.getByText('Font yang paling mirip')).toHaveCount(0);
});

test('other words than those in the photo are not called similar', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await replaceLine(page, 'Kopi');
  await expect(page.getByText('Tidak ada font yang benar-benar mirip')).toBeVisible();
  await undo(page);
  // None of the fonts has these.
  await pickLine(page, '漢字');
  await button(page, 'Cari font yang mirip').click();
  await expect(page.getByText('Tidak ada font yang punya semua huruf ini')).toBeVisible(LONG);
  await expect(texts(page)).toHaveCount(0);
});

test.describe('with the fonts of the computer', () => {
  const addFonts = (page: Page, delay = 0) =>
    page.evaluate(
      ([font, delay]) => {
        const data = Uint8Array.from(atob(font), (c) => c.charCodeAt(0));
        const wait = () => new Promise((resolve) => setTimeout(resolve, delay));
        const local = (fullName: string, blob: () => Blob) => ({
          fullName,
          postscriptName: fullName.replaceAll(' ', ''),
          blob: () => wait().then(blob),
        });
        const broken = () => {
          throw new DOMException('gone', 'NotReadableError');
        };
        const all = [
          local('Hilang', broken),
          local('Rusak', () => new Blob([new Uint8Array(900)])),
          local('Besar', () => new Blob([data, new Uint8Array(6e6)])),
          local('Papan Nama', () => new Blob([data])),
        ];
        Object.assign(window, { queryLocalFonts: async () => all });
      },
      [readFileSync(file(POPPINS)).toString('base64'), delay] as const,
    );

  test('those that are broken are left out, and the one that is used is in the project', async ({ page }) => {
    await addFonts(page);
    await openEditor(page, await signPhoto(page));
    await replaceLine(page);
    await expect(choice(page, 'Papan Nama')).toBeVisible();
    await expect(page.getByRole('radio', { name: /Hilang|Rusak|Besar/ })).toHaveCount(0);
    await expect(page.getByText('Font di komputer ini tidak ikut dicoba')).toHaveCount(0);
    await choice(page, 'Papan Nama').check();
    await button(page, 'Masukkan ke desain').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const download = page.waitForEvent('download');
    await button(page, 'Simpan').click();
    const project = readFileSync(await (await download).path());
    await page.reload();
    page.once('dialog', (dialog) => dialog.accept());
    await page
      .getByTestId('project-file')
      .setInputFiles({ name: 'papan.annasik', mimeType: 'application/json', buffer: project });
    await page
      .getByRole('navigation', { name: 'Isi desain' })
      .getByRole('button', { name: new RegExp(`^${WORDS}`) })
      .click();
    await expect(page.getByLabel('Font', { exact: true }).locator('option:checked')).toHaveText('Papan Nama');
    await expect(page.getByLabel('Lebar huruf')).toHaveValue(/^(69|70|71)$/);
  });

  test('looking can be stopped, and closing the room stops it too', async ({ page }) => {
    await addFonts(page, 3000);
    await openEditor(page, await signPhoto(page));
    await pickLine(page);
    await button(page, 'Cari font yang mirip').click();
    await expect(page.getByRole('progressbar', { name: 'Mencari font…' })).toBeVisible();
    await button(page, 'Berhenti mencari').click();
    await expect(button(page, 'Cari font yang mirip')).toBeEnabled(LONG);
    await expect(texts(page)).toHaveCount(0);
    await button(page, 'Cari font yang mirip').click();
    await expect(button(page, 'Berhenti mencari')).toBeVisible();
    await button(page, 'Batalkan').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.waitForTimeout(3500);
    await expect(page.getByText(WORDS)).toHaveCount(0);
  });
});

test('on a sticker the words are printed, and only the sticker is cut', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await replaceLine(page);
  await button(page, 'Masukkan ke desain').click();
  await expect(page.getByRole('status')).toContainText('Jiplakan ditambahkan');
  await expect(page.getByText('2 objek dipilih')).toBeVisible();
  await expect(page.getByText(`${WORDS} hanya dicetak`)).toBeVisible();
  expect(await loops(page)).toHaveLength(1);
  await undo(page);
  await expect(page.getByText('Grup 2 objek')).toHaveCount(0);
});

test('words in one color are cut where their letters were, also in an object that was turned and mirrored', async ({
  page,
}) => {
  // Dark letters on paper: the paper is left out, and every line is cut.
  await openEditor(page, await signPhoto(page, { ground: '#ffffff', ink: '#000000' }));
  await button(page, 'Masukkan ke desain').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('radio', { name: '90°' }).check();
  await page.getByLabel('Dari tepi kanan', { exact: true }).fill('60');
  await page.getByLabel('Dari tepi depan', { exact: true }).fill('50');
  await page.getByRole('tab', { name: 'Bahan' }).click();
  await page.getByLabel('Cermin seluruh desain').check();
  await page.getByRole('tab', { name: 'Objek' }).click();
  const before = await loops(page);

  await button(page, 'Edit titik').click();
  await replaceLine(page);
  await button(page, 'Simpan perubahan').click();
  await expect(page.getByRole('status')).toContainText('Jiplakan diperbarui');
  await expect(page.getByText('Grup 2 objek')).toBeVisible();
  const after = await loops(page);
  expect(after.length).toBe(before.length);
  // In units of 0.025 mm. A line goes on a bit past its start, and that is in another corner now.
  const places = before.map((loop) => reach([loop]));
  const far = (a: number[], b: number[]) => Math.max(...a.map((n, i) => Math.abs(n - b[i]!)));
  for (const loop of after)
    expect(Math.min(...places.map((place) => far(reach([loop]), place)))).toBeLessThan(25);
  expect(far(reach(after), reach(before))).toBeLessThan(7);
  await undo(page);
  await expect.poll(() => loops(page)).toEqual(before);
});

test('when everything is text there is no empty object beside it', async ({ page }) => {
  await openEditor(page, await signPhoto(page, { hasBar: false, ground: '#ffffff', ink: '#000000' }));
  await replaceLine(page);
  await expect(page.getByText('Jumlah bentuk: 0. Jumlah teks: 1.')).toBeVisible();
  // Without words there is nothing to put in the design.
  await page.getByLabel('Tulisannya').fill('');
  await expect(button(page, 'Masukkan ke desain')).toBeDisabled();
  await page.getByLabel('Tulisannya').fill(WORDS);
  await button(page, 'Masukkan ke desain').click();
  const list = page.getByRole('navigation', { name: 'Isi desain' }).locator('.objects > li');
  await expect(list).toHaveCount(1);
  await expect(list).toContainText(WORDS);
  await expect(page.getByLabel('Lebar', { exact: true })).toHaveValue(/^8[23]/);
  // B has two holes, and each A and the 4 have one.
  expect(await loops(page)).toHaveLength(9 + 5);
});

test('on a card the words come along in their place', async ({ page }) => {
  await button(page, 'Buat kartu').click();
  await openEditor(page, await signPhoto(page));
  await replaceLine(page);
  await button(page, 'Masukkan ke desain').click();
  await expect(page.getByRole('status')).toContainText('Gambar ditambahkan ke kartu');
  await expect(page.getByText('Grup 2 objek')).toBeVisible();
  const list = page.getByRole('navigation', { name: 'Isi desain' });
  const box = async (name: string) => {
    await list.getByRole('button', { name: new RegExp(`^${name}`) }).click();
    const value = (label: string) => page.getByLabel(label, { exact: true }).inputValue();
    return [await value('Lebar'), await value('Jarak dari kiri'), await value('Jarak dari atas')].map(Number);
  };
  const [wide, left, top] = (await box('papan')) as [number, number, number];
  const text = (await box(WORDS)) as [number, number, number];
  // With the 2 mm around a sticker.
  const scale = wide / 104;
  expectNear(text, [82.9 * scale, left + 12.75 * scale, top + 18.5 * scale], 0.15);
});
