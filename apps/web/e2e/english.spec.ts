import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { indonesianIn } from '../test/words';

const root = new URL('../../../', import.meta.url);
const file = (path: string) => new URL(path, root).pathname;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tab = (page: Page, name: 'Objects' | 'Material' | 'Machine') =>
  page.getByRole('tab', { name, exact: true }).click();

test.beforeEach(async ({ page }) => {
  await page.addInitScript({ path: file('reference/webusb-mock.js') });
  await page.addInitScript(() => {
    localStorage['jinka-studio'] ??= JSON.stringify({ unitX: 40, unitY: 40 });
  });
  await page.goto('/');
});
const chooseEnglish = (page: Page) => page.getByLabel('Bahasa (Language)').selectOption('en');

/** Everything a person can read, hear or hover. */
async function expectEnglish(page: Page) {
  const texts = await page.evaluate(() => {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (!node.parentElement?.closest('script, style')) found.push(node.nodeValue ?? '');
    for (const e of document.querySelectorAll('[aria-label], [title]'))
      found.push(e.getAttribute('aria-label') ?? '', e.getAttribute('title') ?? '');
    return found;
  });
  expect(texts.filter((text) => indonesianIn(text).length)).toEqual([]);
}
/** The help behind the question marks too. */
async function expectEnglishHelp(page: Page) {
  await expectEnglish(page);
  for (const info of await page.getByRole('button', { name: /^Info / }).all()) {
    await info.click();
    await expect(page.locator('.popover')).toBeVisible();
    await expectEnglish(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('.popover')).toHaveCount(0);
    // The next key is for what the test picks, not for this button.
    await expect(info).toBeFocused();
  }
}

test('English can be chosen, is remembered, and changes nothing that is cut', async ({ page }) => {
  const plt = async (name: string) => {
    const download = page.waitForEvent('download');
    await button(page, name).click();
    return readFileSync(await (await download).path(), 'utf8');
  };
  await page.getByTestId('file').setInputFiles(file('samples/contoh.svg'));
  const before = await plt('Unduh .plt');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');

  await chooseEnglish(page);
  await expect(page.getByRole('status')).toHaveText('Language changed.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await plt('Download .plt')).toBe(before);
  await page.reload();
  await expect(button(page, 'Cut now')).toBeVisible();
  await button(page, 'Connect machine').click();
  await expect(page.getByLabel('Step size').locator('option').first()).toHaveText('0.01 cm');

  await page.getByLabel('Language', { exact: true }).selectOption('id');
  await expect(button(page, 'Potong sekarang')).toBeVisible();
});

test('nothing stays in Indonesian while designing', async ({ page }) => {
  await chooseEnglish(page);
  for (const name of ['Objects', 'Material', 'Machine'] as const) {
    await tab(page, name);
    await expectEnglishHelp(page);
  }
  await page.getByRole('radio', { name: '3D machine' }).check();
  await expect(button(page, 'From the front')).toBeVisible();
  await expectEnglish(page);
  await page.getByRole('radio', { name: 'Material' }).check();

  // One of each kind, with a note about what is not cut.
  await page.getByTestId('file').setInputFiles({
    name: 'a.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="50mm" viewBox="0 0 50 50"><rect width="40" height="40"/><text>x</text></svg>',
    ),
  });
  await expect(page.getByRole('status')).toContainText('SVG added');
  await expect(page.getByText('Some text was not converted to curves')).toBeVisible();
  await expectEnglishHelp(page);
  await button(page, 'Add text').click();
  await expect(page.getByLabel('Text', { exact: true })).toHaveValue('Name');
  await page.getByLabel('Text', { exact: true }).fill('A 漢\nB');
  await expect(page.getByText('This font has no letter for: 漢')).toBeVisible();
  await expectEnglishHelp(page);
  await page.getByLabel('Lines to cut').selectOption('Letters and outline');
  await button(page, 'Add shape').click();
  await expectEnglish(page);
  await page.getByRole('menuitem', { name: 'Rounded box' }).click();
  await expectEnglishHelp(page);
  await page.getByTestId('file').setInputFiles(file('apps/web/public/icon-192.png'));
  await expect(page.getByRole('status')).toContainText('Picture added');
  await expectEnglishHelp(page);
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByText('4 objects selected')).toBeVisible();
  await expectEnglish(page);

  // What the app says about material, print and problems.
  await tab(page, 'Material');
  await page.getByLabel('Material size').selectOption('A6 portrait (10.5 x 14.8 cm)');
  await page.getByLabel('Kind of material').selectOption('Heat transfer vinyl (polyflex)');
  await expect(page.getByText('must be mirrored')).toBeVisible();
  for (const fabric of ['light', 'dark'])
    for (const isMirrored of [true, false]) {
      await page.getByLabel('Kind of material').selectOption(`Transfer paper, ${fabric} fabric`);
      await page.getByLabel('Mirror the whole design').setChecked(isMirrored);
      await expectEnglish(page);
    }
  await page.getByLabel('Kind of material').selectOption('Heat transfer vinyl (polyflex)');
  await page.getByLabel('Print first, then cut along the print').check();
  await expectEnglish(page);
  await page.getByLabel('Material size').selectOption('A2 portrait (42 x 59.4 cm)');
  await button(page, 'Pack tightly').click();
  await expectEnglish(page);
  await button(page, 'Hide Rounded box').or(button(page, 'Hide Box')).first().click();
  await tab(page, 'Objects');
  await expectEnglish(page);
  await page.getByTestId('file').setInputFiles({ name: 'b.svg', mimeType: '', buffer: Buffer.from('<svg') });
  await expect(page.getByRole('status')).toHaveText('This file is not a valid SVG.');
});

test('nothing stays in Indonesian while the machine works', async ({ page }) => {
  await chooseEnglish(page);
  await button(page, 'Add text').click();
  await expect(button(page, 'Download .plt')).toBeEnabled();
  await tab(page, 'Material');
  await page.getByLabel('Material size').selectOption('A4 portrait (21 x 29.7 cm)');
  await page.getByLabel('Print first, then cut along the print').check();
  await button(page, 'Connect machine').click();
  await expect(page.getByText('Mark 1 of 3')).toContainText('right front cross mark');
  await expectEnglishHelp(page);
  await button(page, 'Record mark 1').click();
  await expect(page.getByRole('status')).toHaveText('Mark 1 is recorded. Go on to the left front mark.');
  await button(page, 'Record mark 2').click();
  await button(page, 'Record mark 3').click();
  await expect(page.getByRole('status')).toContainText('Record them again from the first mark.');
  await expectEnglish(page);

  await page.getByLabel('Print first, then cut along the print').uncheck();
  const progress = page.getByRole('region', { name: 'Machine progress' });
  await button(page, 'Cut now').click();
  await expect(progress).toContainText(/About \d+ (s|min) left, by calculation/);
  await expect(progress).toContainText('Press Offline/Pause on the machine first');
  await expectEnglish(page);
  await button(page, 'Cancel').click();
  await expect(progress).toContainText('Cancelled at about');
  await expectEnglish(page);

  await button(page, 'Connect again').click();
  await page.getByLabel('Step size').selectOption('5 cm');
  await tab(page, 'Machine');
  await page.getByLabel('Time for one side of 15 cm').fill('0.2');
  await button(page, 'Test letter F').click();
  await expect(progress).toContainText(/Done in \d+ s\./, { timeout: 20_000 });
  await expectEnglish(page);
});

test('nothing stays in Indonesian while cutting color layers', async ({ page }) => {
  await chooseEnglish(page);
  await page.getByTestId('file').setInputFiles({
    name: 'a.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="50mm" viewBox="0 0 50 50"><rect width="40" height="40" fill="#fac81e"/><circle cx="20" cy="20" r="9" fill="#141419"/></svg>',
    ),
  });
  await button(page, 'Add text').click();
  await page.getByLabel('Text', { exact: true }).fill('Ann');
  await tab(page, 'Material');
  await page.getByLabel('Kind of material').selectOption('polyflex');
  await page.getByLabel('Split the design by color').check();
  await expect(page.getByRole('radio', { name: /^1\. yellow/ })).toBeVisible();
  await expect(page.getByText('Ann has no color yet')).toBeVisible();
  await expectEnglishHelp(page);
  await button(page, 'Do not cut 1 (yellow)').click();
  await expect(button(page, 'Cut yellow')).toBeVisible();
  await expectEnglish(page);
  await button(page, 'Connect machine').click();
  await button(page, 'Cut now').click();
  await expect(page.getByRole('status')).toContainText('Every layer has been cut');
  await expectEnglish(page);
  await tab(page, 'Objects');
  await expect(button(page, 'Open the color layers')).toBeVisible();
  await expectEnglish(page);
});

test('nothing stays in Indonesian on the shirt', async ({ page }) => {
  await chooseEnglish(page);
  await page.getByTestId('file').setInputFiles({
    name: 'a.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="50mm" viewBox="0 0 50 50"><rect width="40" height="40" fill="#fac81e"/></svg>',
    ),
  });
  await button(page, 'Add text').click();
  await tab(page, 'Material');
  await page.getByLabel('Kind of material').selectOption('Transfer paper, light fabric');
  await page.getByRole('radio', { name: 'Shirt', exact: true }).check();
  await expect(page.getByText('the colors will look dull on this shirt')).toBeVisible();
  await expect(page.getByText('Drag it on the shirt.')).toBeVisible();
  await expect(page.getByText('so it cannot be seen on the shirt')).toBeVisible();
  await expectEnglishHelp(page);
  await page.getByLabel('Turn in 3D').check();
  await expect(button(page, 'From behind')).toBeVisible();
  await expectEnglish(page);
  await page.getByTestId('shirt-file').setInputFiles({
    name: 'shirt.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  });
  await expect(button(page, 'Built-in shirt')).toBeVisible();
  await expect(page.getByLabel('Left side')).toBeVisible();
  await expectEnglish(page);
  await button(page, 'Save picture of the shirt').click();
  await expect(page.getByRole('status')).toContainText('saved to the downloads folder');
  await expectEnglish(page);
});

test('a card is in English too', async ({ page }) => {
  await chooseEnglish(page);
  await button(page, 'Make a card').click();
  await expectEnglishHelp(page);
  await button(page, 'Add text').click();
  // Its font is loaded first. What is added last is chosen.
  await expect(page.locator('.objects li')).toHaveCount(1);
  await expectEnglishHelp(page);
  // A picture has a panel of its own.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [20, 10];
    canvas.getContext('2d')!.fillRect(0, 0, 20, 10);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page
    .getByTestId('file')
    .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(button(page, 'Cover the card')).toBeVisible();
  await expectEnglishHelp(page);
  await page.getByRole('tab', { name: 'Print', exact: true }).click();
  await page.getByLabel('Has a back').check();
  await expectEnglishHelp(page);
  await button(page, 'New').click();
  await expectEnglish(page);
  await page.keyboard.press('Escape');

  // The table, before and after there is something in it, with everything that can be wrong.
  await page.getByRole('tab', { name: 'Data', exact: true }).click();
  await expectEnglishHelp(page);
  await page.getByTestId('csv-file').setInputFiles({
    name: 'a.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name;city\nAnn;London\nBob;'),
  });
  await expect(page.getByRole('status')).toHaveText('Rows added: 2.');
  await page
    .getByTestId('photo-files')
    .setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByText('Photos without a match: 1')).toBeVisible();
  await expectEnglish(page);
  await button(page, '{city}').click();
  await page
    .getByLabel('Text', { exact: true })
    .fill('{city} {no} and a very long line of words, which does not fit on any card of this size');
  await expect(page.locator('.problems')).toContainText('too long');
  await expectEnglishHelp(page);
  await button(page, 'Add shape').click();
  await page.getByRole('menuitem', { name: 'Photo from the data' }).click();
  await expect(page.getByText('There is no photo of Ann yet.')).toBeVisible();
  await expectEnglishHelp(page);
  await button(page, 'Add shape').click();
  await page.getByRole('menuitem', { name: 'QR code' }).click();
  await expect(page.getByLabel('QR content')).toBeVisible();
  await expectEnglishHelp(page);
  // What is wrong is told again in the language that is chosen.
  await page.getByLabel('Language', { exact: true }).selectOption('id');
  await expect(page.locator('.problems')).toContainText('terlalu panjang');
  await chooseEnglish(page);
  await expect(page.locator('.problems')).toContainText('too long');
  await page.getByLabel('Cards to print').selectOption('From one number to another');
  await page.getByRole('tab', { name: 'Data', exact: true }).click();
  await expect(page.getByLabel('First number')).toBeVisible();
  await expectEnglish(page);

  // The same cards on stickers, more than one sheet of them.
  await page.getByRole('tab', { name: 'Print', exact: true }).click();
  await page.getByRole('radio', { name: 'Sticker for a card' }).check();
  await page.getByLabel('Copies of each card').fill('5');
  await expect(page.getByLabel('A4 sheet')).toContainText('Sheet 1 of 2: cards 1 to 2');
  await expect(button(page, 'Print sheet')).toBeEnabled();
  await expectEnglishHelp(page);
  await button(page, 'Connect machine').click();
  await expect(button(page, 'Record mark 1')).toBeVisible();
  await expectEnglish(page);
  await page.getByRole('tab', { name: 'Machine', exact: true }).click();
  await expectEnglish(page);
  await page.getByRole('tab', { name: 'Objects', exact: true }).click();
  await expect(button(page, 'Show the sticker sheet')).toBeVisible();
  await expectEnglish(page);
});

test('tracing a photo is in English too', async ({ page }) => {
  await chooseEnglish(page);
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [200, 100];
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 200, 100);
    g.fillStyle = '#c02020';
    g.fillRect(50, 20, 100, 60);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page
    .getByTestId('trace-file')
    .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(button(page, 'Top left corner')).toBeVisible();
  await expectEnglishHelp(page);
  await page.getByLabel('Real height', { exact: true }).fill('3');
  await expect(button(page, 'Guess the height again')).toBeVisible();
  await expectEnglish(page);
  await button(page, 'Next').click();
  await expect(page.getByText('Number of shapes: 1.')).toBeVisible({ timeout: 20_000 });
  await expectEnglishHelp(page);
  await button(page, 'Edit').click();
  await expectEnglishHelp(page);
  await page.locator('.shape').focus();
  await page.keyboard.press('Enter');
  await button(page, 'Smooth out').click();
  await expect(page.getByText('Nothing here can be made smoother.')).toBeVisible();
  await expectEnglish(page);
  // A bar is a dash in every font, and not much of a plus.
  for (const words of ['-', '+']) {
    await page.getByLabel('What it says').fill(words);
    await button(page, 'Find similar fonts').click();
    await expect(page.getByText('Most similar fonts')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('No font is really similar.')).toHaveCount(words === '+' ? 1 : 0);
    await expectEnglish(page);
    await page.keyboard.press('ControlOrMeta+z');
    await page.locator('.shape').focus();
    await page.keyboard.press('Enter');
  }
  for (const tool of ['Nodes', 'Pen']) {
    await page.getByRole('radio', { name: tool, exact: true }).check();
    await expectEnglish(page);
  }
  await page.getByRole('radio', { name: 'Nodes', exact: true }).check();
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByText('Selected nodes: 4.')).toBeVisible();
  await expectEnglish(page);
  await page.keyboard.press('ArrowRight');
  await button(page, 'Back').click();
  await expect(page.getByText('You have edited the shapes.')).toBeVisible();
  await expectEnglish(page);
  await button(page, 'Add to the design').click();
  await expect(page.getByRole('status')).toContainText('The traced picture was added');
  await expectEnglish(page);
  await button(page, 'Edit nodes').click();
  await expectEnglish(page);
});
