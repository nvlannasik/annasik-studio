import { describe, expect, test } from 'vitest';
import { type Pixels, paletteOf, recolor } from '../src';

type Color = [number, number, number];
const RED: Color = [215, 50, 40];
const WHITE: Color = [250, 250, 250];
const BLACK: Color = [20, 20, 25];
const hex = (color: Color) => `#${color.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
const mix = (a: Color, b: Color, t: number) => a.map((n, i) => Math.round(n + (b[i]! - n) * t)) as Color;

/** Stripes of 20 pixels, with a blend of one pixel between two of them. */
function stripes(colors: Color[], alpha = 255): Pixels {
  const [width, height] = [colors.length * 20, 20];
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    const n = Math.floor(x / 20);
    const isBlend = x % 20 === 19 && n < colors.length - 1;
    data.set([...(isBlend ? mix(colors[n]!, colors[n + 1]!, 0.5) : colors[n]!), alpha], i * 4);
  }
  return { data, width, height };
}
const at = ({ data }: Pixels, x: number) => [...data.subarray(x * 4, x * 4 + 3)];
const near = (found: number[], color: number[]) =>
  found.forEach((n, i) => {
    expect(Math.abs(n - color[i]!)).toBeLessThanOrEqual(2);
  });

describe('colors of a picture', () => {
  test('are listed without blends, light ones first', () => {
    expect(paletteOf(stripes([RED, WHITE, BLACK]))).toEqual([WHITE, RED, BLACK].map(hex));
  });
  test('are none where nothing is', () => {
    expect(paletteOf(stripes([RED], 0))).toEqual([]);
  });
});

describe('another color', () => {
  const picture = stripes([RED, WHITE, BLACK]);
  const blue: Color = [30, 60, 200];
  const changed = recolor(picture, paletteOf(picture), [{ color: hex(RED), into: hex(blue) }]);
  test('replaces exactly the one that was picked', () => {
    expect(at(changed, 5)).toEqual(blue);
    expect(at(changed, 30)).toEqual(WHITE);
    expect(at(changed, 50)).toEqual(BLACK);
  });
  test('also in the blends at its edges, and in no others', () => {
    near(at(changed, 19), mix(blue, WHITE, 0.5));
    near(at(changed, 39), mix(WHITE, BLACK, 0.5));
  });
  test('leaves no line in a gradient', () => {
    const [from, to]: Color[] = [
      [240, 130, 30],
      [240, 190, 90],
    ];
    const data = new Uint8ClampedArray(240 * 4);
    for (let x = 0; x < 240; x++) data.set([...mix(from, to, x / 239), 255], x * 4);
    const after = recolor({ data, width: 240, height: 1 }, [from, to].map(hex), [
      { color: hex(from), into: hex(blue) },
    ]);
    for (let x = 1; x < 240; x++)
      expect(Math.abs(at(after, x)[2]! - at(after, x - 1)[2]!), `at ${x}`).toBeLessThan(18);
  });
  test('leaves the picture it was made of as it is', () => {
    expect(at(picture, 5)).toEqual(RED);
  });
  test('keeps the shades of a color, and what is transparent', () => {
    const shaded = stripes([RED, mix(RED, BLACK, 0.06)], 90);
    const { data } = recolor(shaded, [hex(RED)], [{ color: hex(RED), into: hex(WHITE) }]);
    expect(data[25 * 4]!).toBeLessThan(WHITE[0]);
    expect(data[25 * 4]!).toBeGreaterThan(220);
    expect(data[3]).toBe(90);
  });
  test('two colors can trade places', () => {
    const swapped = recolor(picture, paletteOf(picture), [
      { color: hex(RED), into: hex(BLACK) },
      { color: hex(BLACK), into: hex(RED) },
    ]);
    expect(at(swapped, 5)).toEqual(BLACK);
    expect(at(swapped, 50)).toEqual(RED);
  });
  test('that is not in the picture changes nothing', () => {
    const same = recolor(picture, paletteOf(picture), [{ color: '#123456', into: '#ffffff' }]);
    expect(same.data).toEqual(picture.data);
  });
});
