import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { button, field, file } from './cardPage';

/** Tracing takes some seconds, and more while other tests run beside it. */
const LONG = { timeout: 30_000 };
/** An invented sign of 100 by 60 mm, seen from the front: blue, with a white band, a white ring and a white bar. */
async function signPhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1000, 600];
    const g = canvas.getContext('2d')!;
    const paint = (color: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    paint('#24549c', 0, 0, 1000, 600);
    paint('#ffffff', 100, 80, 800, 120);
    paint('#ffffff', 600, 300, 300, 200);
    g.beginPath();
    g.arc(300, 400, 120, 0, 7);
    g.fill();
    paint('#24549c', 250, 350, 100, 100);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  return { name: 'papan.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}
/** A thick frame on paper, 42 by 32 mm. */
async function framePhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1000, 800];
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1000, 800);
    g.lineWidth = 20;
    g.strokeRect(300, 250, 400, 300);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  return { name: 'bingkai.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}
async function openEditor(page: Page, photo: Awaited<ReturnType<typeof signPhoto>>) {
  await page.getByTestId('trace-file').setInputFiles(photo);
  await expect(button(page, 'Lanjut')).toBeEnabled();
  await button(page, 'Lanjut').click();
  await expect(button(page, 'Rapikan')).toBeEnabled(LONG);
  await button(page, 'Rapikan').click();
  await expect(shapes(page).first()).toBeVisible();
}
const tool = (page: Page, name: 'Pilih' | 'Titik' | 'Pena') =>
  page.getByRole('radiogroup', { name: 'Alat' }).getByRole('radio', { name, exact: true }).check();
const shapes = (page: Page) => page.locator('.shape');
const nodes = (page: Page) => page.locator('.node');
/** Every shape as [x, y, width, height] in mm. */
const boxes = (page: Page) =>
  shapes(page).evaluateAll((all) =>
    all.map((path) => {
      const { x, y, width, height } = (path as SVGPathElement).getBBox();
      return [x, y, width, height].map(Math.round);
    }),
  );
const SIGN = [
  [0, 0, 100, 60],
  [10, 8, 80, 12],
  [60, 30, 30, 20],
  [18, 28, 24, 24],
  [25, 35, 10, 10],
];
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
const click = async (page: Page, x: number, y: number, modifiers: 'Shift'[] = []) => {
  for (const key of modifiers) await page.keyboard.down(key);
  await page.mouse.click(...(await spot(page, x, y)));
  for (const key of modifiers) await page.keyboard.up(key);
};
const undo = (page: Page) => page.keyboard.press('ControlOrMeta+z');
const plt = async (page: Page) => {
  const download = page.waitForEvent('download');
  await button(page, 'Unduh .plt').click();
  return readFileSync(await (await download).path(), 'utf8');
};

test.describe.configure({ timeout: 90_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript({ path: file('reference/webusb-mock.js') });
  await page.addInitScript(() => {
    localStorage['jinka-studio'] ??= JSON.stringify({ displayUnit: 'mm' });
  });
  await page.goto('/');
});

test('shapes are picked, moved, painted and deleted, a ring with its inside', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  expect(await boxes(page)).toEqual(SIGN);
  await expect(page.getByText('Klik bentuk untuk memilihnya')).toBeVisible();

  // The ring takes along what shows through it.
  await click(page, 21, 40);
  await expect(page.getByText('Bentuk yang dipilih: 1.')).toBeVisible();
  await drag(page, [21, 40], [26, 42]);
  await expect.poll(() => boxes(page)).toEqual([...SIGN.slice(0, 3), [23, 30, 24, 24], [30, 37, 10, 10]]);
  await undo(page);
  await expect.poll(() => boxes(page)).toEqual(SIGN);

  // The sign itself is not dragged by accident: that draws a box.
  await drag(page, [55, 25], [95, 55]);
  expect(await boxes(page)).toEqual(SIGN);
  await expect(page.getByText('Bentuk yang dipilih: 1.')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => boxes(page)).toEqual([...SIGN.slice(0, 2), [61, 30, 30, 20], ...SIGN.slice(3)]);
  await undo(page);

  // Another color for the sign shows through the ring too.
  await click(page, 55, 25);
  await page.getByLabel('Warna lain').fill('#ff0000');
  const fills = () => shapes(page).evaluateAll((all) => all.map((path) => path.getAttribute('fill')));
  await expect.poll(fills).toEqual(['#ff0000', '#ffffff', '#ffffff', '#ffffff', '#ff0000']);

  await click(page, 21, 40);
  await click(page, 15, 14, ['Shift']);
  await expect(page.getByText('Bentuk yang dipilih: 2.')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect.poll(() => boxes(page)).toEqual([SIGN[0], SIGN[2]]);
  await expect(page.getByText('Jumlah bentuk: 2.')).toBeVisible();
  await undo(page);
  await expect(shapes(page)).toHaveCount(5);
  // Nothing to add when nothing is left.
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await expect(page.getByText('Tidak ada bentuk lagi.')).toBeVisible();
  await expect(button(page, 'Masukkan ke desain')).toBeDisabled();
});

test('nodes are moved, added, deleted, and made smooth or sharp', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await tool(page, 'Titik');
  await click(page, 75, 40);
  await expect(nodes(page)).toHaveCount(4);

  await drag(page, [90, 50], [95, 55]);
  await expect.poll(async () => (await boxes(page))[2]).toEqual([60, 30, 35, 25]);
  await expect(page.getByText('Titik yang dipilih: 1.')).toBeVisible();
  await undo(page);
  await expect.poll(async () => (await boxes(page))[2]).toEqual(SIGN[2]);

  // A click on the line adds one, and it can be pulled right away.
  await drag(page, [75, 50], [75, 56]);
  await expect(nodes(page)).toHaveCount(5);
  await expect.poll(async () => (await boxes(page))[2]).toEqual([60, 30, 30, 26]);
  const curve = () => shapes(page).nth(2).getAttribute('d');
  expect(await curve()).not.toContain('C');
  await page.getByRole('radio', { name: 'Halus', exact: true }).check();
  expect(await curve()).toContain('C');
  const before = await curve();
  await page.getByRole('radio', { name: 'Lancip', exact: true }).check();
  expect(await curve()).toBe(before);

  // Its handle bends the line on one side only, because it is sharp.
  const handle = page.locator('[data-which="after"]').first();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40, { steps: 3 });
  await page.mouse.up();
  expect(await curve()).not.toBe(before);

  // Without the node the line still bends about the same. Made straight, it is as it was.
  await page.keyboard.press('Delete');
  await expect(nodes(page)).toHaveCount(4);
  expect((await boxes(page))[2]![3]).toBeGreaterThan(23);
  await page.keyboard.press('ControlOrMeta+a');
  await button(page, 'Luruskan garis').click();
  await expect.poll(async () => (await boxes(page))[2]).toEqual(SIGN[2]);
});

test('a rough line is made straight, and a whole shape smooth', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await tool(page, 'Titik');
  await click(page, 75, 40);
  // Each time where the line is now, which goes from the last node to the corner.
  let [lastX, lastY] = [60, 50];
  for (const x of [65, 70, 75, 80, 85]) {
    const y = lastY + ((50 - lastY) * (x - lastX)) / (90 - lastX);
    [lastX, lastY] = [x, x % 10 ? 52 : 49];
    await drag(page, [x, y], [lastX, lastY]);
  }
  await expect(nodes(page)).toHaveCount(9);
  // A box around the lower edge picks all of its nodes.
  await drag(page, [55, 46], [95, 56]);
  await expect(page.getByText('Titik yang dipilih: 7.')).toBeVisible();
  await button(page, 'Luruskan garis').click();
  await expect(nodes(page)).toHaveCount(4);
  await expect.poll(async () => (await boxes(page))[2]).toEqual(SIGN[2]);
  await undo(page);
  await expect(nodes(page)).toHaveCount(9);

  await drag(page, [55, 46], [95, 56]);
  await button(page, 'Haluskan').click();
  await expect.poll(() => nodes(page).count()).toBeLessThan(9);
  await undo(page);
  await tool(page, 'Pilih');
  await click(page, 75, 40);
  // Teeth as large as these could be meant to be there, and then the app says so.
  await button(page, 'Haluskan').click();
  await expect(page.getByText('Tidak ada lagi yang bisa dihaluskan di sini.')).toBeVisible();
  // It is not said of another shape.
  await click(page, 21, 40);
  await expect(page.getByText('Tidak ada lagi yang bisa dihaluskan di sini.')).toBeHidden();
});

test('a double click makes a node smooth, and the next one makes it sharp again', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await tool(page, 'Titik');
  await click(page, 75, 40);
  const bar = shapes(page).nth(2);
  const box = await bar.getAttribute('d');
  const dot = nodes(page).filter({ has: page.locator('circle:not(.touch)') });
  await expect(dot).toHaveCount(0);
  const twice = async (x: number, y: number) => page.mouse.dblclick(...(await spot(page, x, y)));
  await twice(60, 30);
  await expect(dot).toHaveCount(1);
  await expect(page.getByRole('radio', { name: 'Halus' })).toBeChecked();
  await expect(bar).not.toHaveAttribute('d', box!);
  await twice(60, 30);
  await expect(dot).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Lancip' })).toBeChecked();
  // Each is one step.
  await undo(page);
  await expect(dot).toHaveCount(1);
  await undo(page);
  await expect(bar).toHaveAttribute('d', box!);

  // Of several nodes only the one that is clicked. The others stay picked.
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByText('Titik yang dipilih: 4.')).toBeVisible();
  await twice(90, 50);
  await expect(dot).toHaveCount(1);
  await expect(page.getByText('Titik yang dipilih: 4.')).toBeVisible();
  await undo(page);

  // On the line it adds one node, as a single click does. Moving a node twice in a row changes only its place.
  await twice(75, 30);
  await expect(nodes(page)).toHaveCount(5);
  await expect(dot).toHaveCount(0);
  await drag(page, [60, 30], [62, 32]);
  await drag(page, [62, 32], [60, 30]);
  await expect(dot).toHaveCount(0);
});

test('a new shape is drawn node by node', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await tool(page, 'Pena');
  await click(page, 45, 24);
  await click(page, 55, 24);
  await click(page, 55, 28);
  // The last one is taken back, and the room behind it keeps what was done before.
  await undo(page);
  await click(page, 50, 29);
  await page.keyboard.press('Enter');
  await expect(shapes(page)).toHaveCount(6);
  await expect.poll(async () => (await boxes(page))[5]).toEqual([45, 24, 10, 5]);
  // Right away one can go on with its nodes.
  await expect(nodes(page)).toHaveCount(3);

  // Dragging makes it round, and a click on the first node closes it.
  await tool(page, 'Pena');
  await drag(page, [45, 50], [45, 46]);
  await drag(page, [55, 50], [55, 54]);
  await click(page, 45, 50);
  await expect(shapes(page)).toHaveCount(7);
  await expect(shapes(page).nth(6)).toHaveAttribute('d', /C/);

  await tool(page, 'Pena');
  await click(page, 5, 5);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await expect(shapes(page)).toHaveCount(7);
});

test('after an undo nothing else is picked than what one chose', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  // The white bar goes, and then the ring has its number.
  await click(page, 75, 40);
  await page.keyboard.press('Delete');
  await click(page, 21, 40);
  await expect(page.getByText('Bentuk yang dipilih: 1.')).toBeVisible();
  await undo(page);
  await expect(shapes(page)).toHaveCount(5);
  await page.keyboard.press('Delete');
  await expect(page.getByText('Klik bentuk untuk memilihnya')).toBeVisible();
  expect(await boxes(page)).toEqual(SIGN);

  // The same for the nodes: the one that was added is gone, and no other takes its place.
  await tool(page, 'Titik');
  await click(page, 75, 40);
  await drag(page, [75, 50], [75, 56]);
  await expect(page.getByText('Titik yang dipilih: 1.')).toBeVisible();
  await undo(page);
  await expect(nodes(page)).toHaveCount(4);
  await page.keyboard.press('Delete');
  await expect(nodes(page)).toHaveCount(4);

  // But after moving it back one can go on with the same one.
  await nodes(page).first().click();
  await page.keyboard.press('ArrowRight');
  await undo(page);
  await expect(page.getByText('Titik yang dipilih: 1.')).toBeVisible();
});

test('the keyboard alone can pick and move a node', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await shapes(page).nth(2).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('a');
  await expect(nodes(page)).toHaveCount(4);
  await nodes(page).first().focus();
  await page.keyboard.press('Space');
  await expect(nodes(page).first()).toHaveAttribute('aria-pressed', 'true');
  const before = await nodes(page).first().getAttribute('transform');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(nodes(page).first()).not.toHaveAttribute('transform', before!);
});

test('scrolling moves the view every way, and with a key or a pinch it zooms', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  const whole = await spot(page, 50, 30);
  await page.mouse.move(...whole);
  // Everything is in view, so there is nothing to scroll to.
  await page.mouse.wheel(80, 80);
  await page.waitForTimeout(200);
  expect(await spot(page, 50, 30)).toEqual(whole);

  await button(page, 'Perbesar').click();
  await button(page, 'Perbesar').click();
  await page.mouse.move(...whole);
  const size = async () => (await spot(page, 60, 30))[0] - (await spot(page, 50, 30))[0];
  const [start, large] = [await spot(page, 50, 30), await size()];
  const place = async () => (await spot(page, 50, 30)).map((n, i) => Math.round(n - start[i]!));
  await page.mouse.wheel(0, 90);
  await expect.poll(place).toEqual([0, -90]);
  await page.mouse.wheel(70, -130);
  await expect.poll(place).toEqual([-70, 40]);
  expect(await size()).toBeCloseTo(large, 1);
  // Not past the edge of the drawing, and from there straight back.
  await page.mouse.wheel(-5000, -5000);
  await expect.poll(async () => (await place())[1]!).toBeGreaterThan(100);
  await page.waitForTimeout(200);
  const [x, y] = await place();
  await page.mouse.wheel(60, 50);
  await expect.poll(place).toEqual([x! - 60, y! - 50]);

  await page.keyboard.down('ControlOrMeta');
  await page.mouse.wheel(0, -20);
  await page.keyboard.up('ControlOrMeta');
  await expect.poll(size).toBeGreaterThan(large * 1.02);
});

test('zooming in keeps the place under the pointer, and the view can be moved', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  const at = await spot(page, 75, 40);
  await page.mouse.move(...at);
  await page.keyboard.down('Meta');
  await page.mouse.wheel(0, -600);
  await page.keyboard.up('Meta');
  // The browser tells the place of a wheel in whole pixels.
  await expect.poll(async () => Math.abs((await spot(page, 75, 40))[0] - at[0])).toBeLessThan(3);
  const far = await spot(page, 90, 50);
  expect(far[0] - at[0]).toBeGreaterThan(200);
  const from = await spot(page, 75, 40);
  await page.keyboard.down('Space');
  await page.mouse.down();
  await page.mouse.move(at[0] - 60, at[1] - 30, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  await expect.poll(async () => (await spot(page, 75, 40))[0]).toBeCloseTo(from[0] - 60, 0);
  expect(await boxes(page)).toEqual(SIGN);
  await button(page, 'Paskan ke layar').click();
  await expect.poll(async () => (await spot(page, 75, 40))[0]).toBeCloseTo(at[0], 0);
});

test('choosing other colors makes the shapes again, and undo brings the edited ones back', async ({
  page,
}) => {
  await openEditor(page, await signPhoto(page));
  await click(page, 75, 40);
  await page.keyboard.press('Delete');
  await expect(shapes(page)).toHaveCount(4);
  await button(page, 'Kembali').click();
  await expect(page.getByText('Bentuknya sudah kamu rapikan')).toBeVisible();
  const traced = page.getByRole('img', { name: 'Hasil jiplakan' }).locator('path');
  await expect(traced).toHaveCount(4);
  await page.getByLabel('Warna 1 (putih)', { exact: true }).uncheck();
  await expect(traced).toHaveCount(2, LONG);
  await undo(page);
  await expect(traced).toHaveCount(4, LONG);
  // One step further back, one sees the shape come back where it was deleted.
  await undo(page);
  await expect(shapes(page)).toHaveCount(5, LONG);
});

test('edits are not lost by one click', async ({ page }) => {
  await openEditor(page, await signPhoto(page));
  await click(page, 75, 40);
  await page.keyboard.press('Delete');
  page.once('dialog', (dialog) => dialog.dismiss());
  await button(page, 'Batalkan').click();
  await expect(shapes(page)).toHaveCount(4);
  page.once('dialog', (dialog) => dialog.accept());
  await button(page, 'Batalkan').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a traced object is edited later, and the rest of it is cut in the same place', async ({ page }) => {
  await openEditor(page, await framePhoto(page));
  await button(page, 'Masukkan ke desain').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('radio', { name: '90°' }).check();
  await field(page, 'Dari tepi kanan').fill('60');
  await field(page, 'Dari tepi depan').fill('50');
  await page.getByRole('tab', { name: 'Bahan' }).click();
  await page.getByLabel('Cermin seluruh desain').check();
  await page.getByRole('tab', { name: 'Objek' }).click();
  const loops = (text: string) => text.match(/PU\d+,\d+;(PD\d+,\d+;)+/g)!;
  const before = loops(await plt(page));
  expect(before).toHaveLength(2);

  // A triangle beside it makes the whole object wider on one side.
  await button(page, 'Edit titik').click();
  await expect(shapes(page)).toHaveCount(1);
  await expect(button(page, 'Simpan perubahan')).toBeDisabled();
  await tool(page, 'Pena');
  await click(page, 10, 30);
  await click(page, 20, 30);
  await click(page, 15, 40);
  await page.keyboard.press('Enter');
  await button(page, 'Simpan perubahan').click();
  await expect(page.getByRole('status')).toContainText('Jiplakan diperbarui');
  const after = loops(await plt(page));
  expect(after).toHaveLength(3);
  const far = (a: string, b: string) => {
    const [p, q] = [a, b].map((text) => text.match(/\d+/g)!.map(Number));
    return p!.length === q!.length ? Math.max(...p!.map((n, i) => Math.abs(n - q![i]!))) : Infinity;
  };
  // To a unit of the machine, which is 0.025 mm.
  for (const loop of before)
    expect(Math.min(...after.map((other) => far(loop, other)))).toBeLessThanOrEqual(1);

  // It is one step of the design.
  await undo(page);
  await expect.poll(async () => loops(await plt(page))).toEqual(before);
});
