import { describe, expect, test } from 'vitest';
import { clothOf, dye, lightIn, type Pixels, printOn, visibleBox } from '../src';

type Rgba = [number, number, number, number];
function picture(width: number, height: number, at: (x: number, y: number) => Rgba): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(at(x, y), (y * width + x) * 4);
  return { data, width, height };
}
const pixel = ({ data, width }: Pixels, x: number, y: number) => [
  ...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
];
const RED: Rgba = [200, 40, 40, 255];
const WHOLE = { x: 0, y: 0, w: 200, h: 200 };

describe('flat cloth', () => {
  const cloth = clothOf(picture(200, 200, () => [100, 100, 100, 255]));
  const normal = lightIn(cloth, WHOLE);
  const art = picture(40, 20, (x) => (x < 20 ? RED : [0, 0, 0, 0]));

  test('shows a print where it was put, in one piece', () => {
    const { pixels, at } = printOn(cloth, normal, art, [50, 60]);
    const on = (x: number, y: number) => pixel(pixels, x - at[0], y - at[1]);
    expect(on(50, 60)).toEqual(on(69, 79));
    expect(on(60, 70)[3]).toBe(255);
    expect(on(60, 70)[0]).toBeGreaterThan(180);
    for (const [x, y] of [
      [49, 70],
      [70, 70],
      [60, 59],
      [60, 80],
    ] as const)
      expect(on(x, y)[3]).toBe(0);
  });
  test('lets the cloth show through clear film, which has no folds of its own', () => {
    const { pixels, at } = printOn(cloth, normal, art, [50, 60], true);
    expect(pixel(pixels, 60 - at[0], 70 - at[1])).toEqual(RED);
  });
  test('takes any color', () => {
    expect(pixel(dye(cloth, normal, [20, 60, 120]), 100, 100)).toEqual([20, 60, 120, 255]);
  });
  test('a print may hang over the edge of the photo', () => {
    const { pixels, at } = printOn(cloth, normal, art, [-10, -10]);
    expect(pixel(pixels, -5 - at[0], -5 - at[1])[3]).toBe(0);
    expect(pixel(pixels, 5 - at[0], 5 - at[1])[3]).toBe(255);
  });
});

describe('cloth with a fold', () => {
  // Darker towards a line in the middle.
  const photo = picture(200, 200, (x) => {
    const light = 120 - 60 * Math.exp(-(((x - 100) / 12) ** 2));
    return [light, light, light, x < 180 ? 255 : 0];
  });
  const cloth = clothOf(photo);
  const normal = lightIn(cloth, WHOLE);

  test('is as light as most of it', () => {
    expect(normal * 255).toBeGreaterThan(115);
    expect(normal * 255).toBeLessThan(122);
  });
  test('is darker in the fold, in any color, and so is the print', () => {
    for (const color of [
      [230, 230, 225],
      [25, 25, 28],
    ] as const) {
      const dyed = dye(cloth, normal, color);
      expect(pixel(dyed, 100, 50)[0]).toBeLessThan(pixel(dyed, 30, 50)[0]! * 0.8);
    }
    const { pixels, at } = printOn(
      cloth,
      normal,
      picture(120, 40, () => RED),
      [40, 40],
    );
    expect(pixel(pixels, 100 - at[0], 60 - at[1])[0]).toBeLessThan(
      pixel(pixels, 45 - at[0], 60 - at[1])[0]! * 0.8,
    );
  });
  test('bends the lines of a print on both sides, and not far from it', () => {
    // Where a print of 1 pixel wide columns, each in a color of its own, ends up.
    const columns = picture(120, 40, (x) => [x * 2, x * 2, x * 2, 255]);
    const { across, down } = cloth;
    const shift = (x: number) => across[60 * 200 + x]!;
    expect(shift(90)).toBeLessThan(-0.05);
    expect(shift(110)).toBeGreaterThan(0.05);
    expect(shift(20)).toBeCloseTo(0, 2);
    expect(down[60 * 200 + 90]).toBeCloseTo(0, 5);
    expect(printOn(cloth, normal, columns, [40, 40]).pixels.data).toHaveLength(
      printOn(cloth, normal, columns, [41, 40]).pixels.data.length,
    );
  });
  test('ends where the cloth ends, and keeps that edge when dyed', () => {
    const { pixels, at } = printOn(
      cloth,
      normal,
      picture(60, 40, () => RED),
      [140, 40],
    );
    expect(pixel(pixels, 170 - at[0], 60 - at[1])[3]).toBe(255);
    expect(pixel(pixels, 190 - at[0], 60 - at[1])[3]).toBe(0);
    expect(pixel(dye(cloth, normal, [230, 230, 225]), 190, 60)[3]).toBe(0);
  });
});

test('a print keeps its own color at soft edges, without a dark line', () => {
  const cloth = clothOf(picture(100, 100, (x) => [90 + (x % 7), 90, 90, 255]));
  const { pixels } = printOn(
    cloth,
    lightIn(cloth, { x: 0, y: 0, w: 100, h: 100 }),
    picture(30, 30, (x) => [240, 240, 240, x === 0 ? 100 : 255]),
    [30, 30],
  );
  for (let i = 0; i < pixels.data.length; i += 4)
    if (pixels.data[i + 3]! > 20) expect(pixels.data[i]).toBeGreaterThan(190);
});

test('empty space around a design does not count', () => {
  const inside = (x: number, y: number) => x >= 10 && x < 30 && y >= 5 && y < 12;
  expect(visibleBox(picture(50, 40, (x, y) => (inside(x, y) ? RED : [0, 0, 0, 0])))).toEqual({
    x: 10,
    y: 5,
    w: 20,
    h: 7,
  });
  expect(visibleBox(picture(5, 4, () => [0, 0, 0, 0]))).toBeNull();
});
