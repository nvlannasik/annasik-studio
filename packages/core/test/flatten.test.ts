import { describe, expect, test } from 'vitest';
import {
  evenLight,
  flatten,
  frameSize,
  isOnPaper,
  isUsable,
  type PhotoFrame,
  type Point,
  pointIn,
  separate,
  softened,
} from '../src';

/** A photo of a board of 8 by 5 squares, seen through `frame`. */
function photo(frame: PhotoFrame, width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  // Every pixel of the photo gets the color of the nearest point of the board. Slow, but a way of its own.
  const STEPS = 1200;
  for (let j = 0; j <= STEPS; j++)
    for (let i = 0; i <= STEPS; i++) {
      const [u, v] = [i / STEPS, j / STEPS];
      const [x, y] = pointIn(frame, [u, v]);
      const at = (Math.floor(y) * width + Math.floor(x)) * 4;
      const isDark = (Math.floor(u * 8 - 1e-9) + Math.floor(v * 5 - 1e-9)) % 2 === 0;
      if (at >= 0 && at < data.length) data.fill(isDark ? 0 : 255, at, at + 3);
    }
  return { data, width, height };
}
/** The share of the pixels, away from the edges of the squares, that have the right color. */
function share(frame: PhotoFrame) {
  const flat = flatten(photo(frame, 600, 500), frame, 400, 250);
  let [right, all] = [0, 0];
  for (let y = 0; y < 250; y++)
    for (let x = 0; x < 400; x++) {
      const isEdge = [(x + 0.5) % 50, (y + 0.5) % 50].some((n) => n < 2 || n > 48);
      if (isEdge) continue;
      const isDark = (Math.floor(x / 50) + Math.floor(y / 50)) % 2 === 0;
      all++;
      if (flat.data[(y * 400 + x) * 4]! < 128 === isDark) right++;
    }
  return right / all;
}
const STRAIGHT: PhotoFrame['bends'] = [0, 0, 0, 0];

describe('a photo made flat', () => {
  test('a sign seen from the side becomes straight', () => {
    const corners: PhotoFrame['corners'] = [
      [60, 90],
      [540, 30],
      [500, 450],
      [110, 380],
    ];
    expect(share({ corners, bends: STRAIGHT })).toBeGreaterThan(0.995);
  });
  test('a sign around a pole becomes straight', () => {
    const corners: PhotoFrame['corners'] = [
      [60, 60],
      [540, 60],
      [520, 400],
      [80, 420],
    ];
    expect(share({ corners, bends: [-25, 4, 35, -6] })).toBeGreaterThan(0.995);
  });
  test('the corners and the middles of the sides are where they were put', () => {
    const corners: PhotoFrame['corners'] = [
      [0, 0],
      [100, 0],
      [100, 80],
      [0, 80],
    ];
    const frame: PhotoFrame = { corners, bends: [-10, 0, 10, 5] };
    const near = (a: Point, b: Point) =>
      a.forEach((n, i) => {
        expect(n).toBeCloseTo(b[i]!, 6);
      });
    near(pointIn(frame, [0, 0]), [0, 0]);
    near(pointIn(frame, [1, 1]), [100, 80]);
    // More is further out on every side.
    near(pointIn(frame, [0.5, 0]), [50, 10]);
    near(pointIn(frame, [0.5, 1]), [50, 90]);
    near(pointIn(frame, [0, 0.5]), [-5, 40]);
  });
  test('the shape of the sign is known from its sides', () => {
    const corners: PhotoFrame['corners'] = [
      [0, 0],
      [200, 0],
      [200, 100],
      [0, 100],
    ];
    expect(frameSize({ corners, bends: STRAIGHT })).toEqual([200, 100]);
  });
  test('corners that cross or lie on each other are refused', () => {
    const [a, b, c, d]: PhotoFrame['corners'] = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ];
    expect(isUsable({ corners: [a, b, c, d], bends: STRAIGHT })).toBe(true);
    expect(isUsable({ corners: [b, a, c, d], bends: STRAIGHT })).toBe(false);
    expect(isUsable({ corners: [a, a, c, d], bends: STRAIGHT })).toBe(false);
    expect(isUsable({ corners: [a, b, [30, 20], d], bends: STRAIGHT })).toBe(false);
  });
});

describe('the light on a sheet of paper', () => {
  const [width, height] = [600, 400];
  const isLine = (x: number, y: number) => Math.abs(Math.hypot(x - 300, y - 200) - 120) < 9;
  const isRed = (x: number, y: number) => x > 380 && x < 560 && Math.abs(y - 60) < 9;
  const isFilled = (x: number, y: number) => Math.abs(x - 300) < 90 && Math.abs(y - 200) < 60;
  /** Ink on yellowish paper. The right side lies in the shadow of a hand. */
  function drawing(paper = [236, 232, 222], filled?: number[]) {
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const shade = 1 - 0.55 / (1 + Math.exp(-(x - 330) / 12));
        const color =
          filled && isFilled(x, y)
            ? filled
            : isLine(x, y)
              ? [35, 35, 42]
              : isRed(x, y)
                ? [190, 40, 35]
                : paper;
        color.forEach((c, i) => {
          data[(y * width + x) * 4 + i] = c * shade + ((x * 7 + y * 13 + i * 5) % 9) - 4;
        });
      }
    return { data, width, height };
  }
  test('is made even, so a shadow is no color of its own', () => {
    const { palette, labels } = separate(softened(evenLight(drawing())), { count: 3, scale: 0.25 });
    expect(palette).toHaveLength(3);
    // Paper is white, so no ink is wasted on it.
    expect(Number.parseInt(palette[0]!.slice(1, 3), 16)).toBeGreaterThan(245);
    let wrong = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const expected = isLine(x, y) ? 3 : isRed(x, y) ? 2 : 1;
        if (labels[y * width + x] !== expected) wrong++;
      }
    expect(wrong / labels.length).toBeLessThan(0.01);
  });
  test.each([
    ['black', [35, 35, 42]],
    ['red', [190, 40, 35]],
    ['light blue', [110, 170, 225]],
    ['yellow', [240, 205, 60]],
  ])('a large area of %s ink stays full', (_, ink) => {
    const { palette, labels } = separate(softened(evenLight(drawing(undefined, ink))), {
      count: 4,
      scale: 0.25,
    });
    const middle = labels[200 * width + 300];
    expect(palette[middle! - 1]).not.toBe(palette[0]);
    let hollow = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) if (isFilled(x, y) && labels[y * width + x] === 1) hollow++;
    expect(hollow / (179 * 119)).toBeLessThan(0.02);
    // And the shadow beside it is still gone.
    expect(labels[200 * width + 560]).toBe(1);
  });
  test('only matters for what is drawn on paper', () => {
    expect(isOnPaper(drawing())).toBe(true);
    expect(isOnPaper(drawing([40, 80, 160]))).toBe(false);
    expect(isOnPaper(drawing([30, 30, 32]))).toBe(false);
  });
});
