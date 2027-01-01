import { readdirSync, readFileSync } from 'node:fs';
import { applyMatrix, bounds, fitFont, type Letter, letterOf, lettersIn, type Path, weld } from '@jinka/core';
import { describe, expect, test } from 'vitest';
import { EM_MM, glyphsOf, loadFont, type TextOptions, textToPaths } from '../src';

const folder = new URL('../../../apps/web/src/fonts/', import.meta.url);
const fonts = Object.fromEntries(
  readdirSync(folder).map((name) => {
    const file = readdirSync(new URL(`${name}/`, folder)).find((f) => f.endsWith('.ttf'))!;
    return [name, loadFont(readFileSync(new URL(`${name}/${file}`, folder)))];
  }),
);
const plain: Omit<TextOptions, 'text'> = {
  letterSpacing: 0,
  stretch: 1,
  lineHeight: 1.2,
  align: 'left',
  weld: false,
};
/** Letters as they are found in a photo: from left to right, `scale` times as large, with the left end at 30, 80. */
function seen(name: string, text: string, scale: number, change: Partial<TextOptions> = {}): Letter[] {
  const { paths } = textToPaths(fonts[name]!, { ...plain, ...change, text });
  const placed = applyMatrix(paths, [scale, 0, 0, scale, 30, 80]);
  // Every outer line with its holes.
  const boxes = placed.map((path) => bounds([path]));
  const isIn = (i: number, k: number) => {
    const [a, b] = [boxes[i]!, boxes[k]!];
    return i !== k && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  };
  const parts = placed.flatMap((path, i): Path[][] =>
    placed.some((_, k) => isIn(i, k)) ? [] : [[path, ...placed.filter((_, k) => isIn(k, i))]],
  );
  return lettersIn(parts);
}
const fits = (letters: Letter[], text: string) =>
  Object.entries(fonts)
    .flatMap(([name, font]) => {
      const found = glyphsOf(font, text);
      const fit = found && fitFont(letters, found.glyphs, found.columns);
      return fit ? [{ name, ...fit }] : [];
    })
    .sort((a, b) => b.score - a.score);

describe('which font it is', () => {
  test.each(Object.keys(fonts).filter((name) => !['greatvibes', 'pacifico'].includes(name)))('%s', (name) => {
    const text = 'Kopi & Roti 0725';
    const [best, second] = fits(seen(name, text, 0.4), text);
    expect(best!.name).toBe(name);
    expect(best!.score).toBeGreaterThan(0.9);
    expect(second!.score).toBeLessThan(best!.score - 0.1);
  });
  test('its size, place and width come back', () => {
    const text = '0700 123 4569';
    const [best] = fits(seen('poppins', text, 0.7, { stretch: 0.3, letterSpacing: 0.05 }), text);
    expect(best!.name).toBe('poppins');
    expect(best!.scale).toBeCloseTo(0.7, 2);
    expect(best!.stretch).toBeCloseTo(0.3, 2);
    expect(best!.spacing / EM_MM).toBeCloseTo(0.05, 2);
    expect(best!.x).toBeCloseTo(30, 1);
    expect(best!.y).toBeCloseTo(80, 1);
  });
  test('a script of which the letters are joined', () => {
    const text = 'Toko Melati';
    const letters = seen('pacifico', text, 0.5, { weld: true });
    expect(letters.length).toBeLessThan(5);
    const [best] = fits(letters, text);
    expect(best!.name).toBe('pacifico');
    expect(best!.stretch).toBeCloseTo(1, 1);
  });
  test('letters that grew together, and one that fell apart', () => {
    const text = 'KEDO LUX';
    const letters = seen('bebasneue', text, 0.5);
    expect(letters).toHaveLength(7);
    // E and D touch in the photo.
    const [k, e, d, o, ...rest] = letters as [Letter, Letter, Letter, Letter, ...Letter[]];
    const joined = letterOf(weld([...e.paths, ...d.paths]));
    const [fit] = fits([k, joined, o, ...rest], text);
    expect(fit!.name).toBe('bebasneue');
    expect(fit!.score).toBeGreaterThan(0.9);
    // Of the O only its two sides are left.
    const { x, y, w: wide, h } = o.box;
    const half = (from: number): Path => ({
      closed: true,
      pts: [
        [x + from * wide, y],
        [x + (from + 0.4) * wide, y],
        [x + (from + 0.4) * wide, y + h],
        [x + from * wide, y + h],
      ],
    });
    const broken = [k, e, d, letterOf([half(0)]), letterOf([half(0.6)]), ...rest];
    expect(fits(broken, text)[0]!.name).toBe('bebasneue');
  });
  test('other words than those in the photo fit no font', () => {
    expect(fits(seen('poppins', 'KEDO LUX', 1), 'Kopi 123')[0]!.score).toBeLessThan(0.6);
  });
  test('a font without one of the letters is left out', () => {
    expect(glyphsOf(fonts.bebasneue!, 'A 漢')).toBeNull();
    expect(fitFont([], [], [])).toBeNull();
    expect(fits(seen('poppins', '-', 1), '-')[0]!.score).toBeGreaterThan(0.5);
  });
});

test('the dot of an i belongs to it, and a letter beside it does not', () => {
  expect(seen('poppins', 'ili:%', 1)).toHaveLength(5);
});
