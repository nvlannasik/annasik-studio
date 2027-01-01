import { describe, expect, test } from 'vitest';
import { areaOf, bounds, joinColors, layerPaths, type Path, separate } from '../src';

type Color = [number, number, number];
const YELLOW: Color = [250, 200, 30];
const RED: Color = [215, 50, 40];
const BLACK: Color = [20, 20, 25];
const inDisc = (cx: number, cy: number, r: number) => (x: number, y: number) =>
  Math.hypot(x - cx, y - cy) <= r;
const inBox = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) =>
  x >= x0 && x < x1 && y >= y0 && y < y1;
type Shape = [Color, (x: number, y: number) => boolean];

/** Draws one shape over the other with soft edges, like a real image. */
function picture(size: number, shapes: Shape[]) {
  const data = new Uint8ClampedArray(size * size * 4);
  const parts = [0.125, 0.375, 0.625, 0.875];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (const dx of parts)
        for (const dy of parts) {
          const color = shapes.findLast(([, isIn]) => isIn(x + dx, y + dy))?.[0];
          if (!color) continue;
          color.forEach((c, i) => {
            sum[i]! += c;
          });
          sum[3]! += 1;
        }
      const at = (y * size + x) * 4;
      for (let i = 0; i < 3; i++) data[at + i] = sum[3] ? sum[i]! / sum[3]! : 0;
      data[at + 3] = (sum[3]! / 16) * 255;
    }
  return { data, width: size, height: size };
}
const area = (paths: Path[]) => {
  // Outer lines and holes run in opposite directions.
  let sum = 0;
  for (const { pts } of paths)
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length]!;
      sum += (x * ny - nx * y) / 2;
    });
  return Math.abs(sum);
};
/** The lines may be off by a hundredth of a mm, over the 90 mm or less that they are long. */
const expectArea = (paths: Path[], mm2: number) => expect(Math.abs(area(paths) - mm2)).toBeLessThan(0.9);
const SCALE = 0.1;
const cut = (shapes: Shape[], overlap: number, order?: number[], size = 300) => {
  const parts = separate(picture(size, shapes), { scale: SCALE });
  return layerPaths(parts, order ?? parts.palette.map((_, i) => i + 1), { scale: SCALE, overlap });
};
const face: Shape[] = [
  [YELLOW, inDisc(150, 150, 100)],
  [BLACK, inDisc(150, 150, 40)],
];

describe('colors of a picture', () => {
  test('are found without the blends at soft edges, light ones first', () => {
    const { palette } = separate(picture(300, [...face, [RED, inBox(100, 20, 200, 90)]]), { scale: SCALE });
    expect(palette).toEqual(['#fac81e', '#d73228', '#141419']);
  });
  test('a small area still counts, a speck does not', () => {
    const eye: Shape = [BLACK, inDisc(150, 150, 8)];
    const dust: Shape = [RED, inDisc(100, 150, 3)];
    const parts = separate(picture(300, [face[0]!, eye, dust]), { scale: SCALE });
    expect(parts.palette).toEqual(['#fac81e', '#141419']);
    expect(parts.labels[150 * 300 + 100]).toBe(1);
  });
  test('fewer can be asked for: the least important one joins the most similar', () => {
    const shapes: Shape[] = [
      [YELLOW, inDisc(150, 150, 100)],
      [RED, inBox(100, 100, 200, 200)],
      [[160, 30, 30], inBox(120, 120, 140, 140)],
    ];
    expect(separate(picture(300, shapes), { scale: SCALE, count: 3 }).palette).toHaveLength(3);
    expect(separate(picture(300, shapes), { scale: SCALE, count: 2 }).palette).toEqual([
      '#fac81e',
      '#d73228',
    ]);
  });
  test('a gradient becomes at most eight flat colors', () => {
    const picture = { data: new Uint8ClampedArray(256 * 64 * 4), width: 256, height: 64 };
    for (let i = 0; i < 256 * 64; i++) picture.data.set([i % 256, 80, 255 - (i % 256), 255], i * 4);
    const { palette, labels } = separate(picture, { scale: 1 });
    expect(palette.length).toBeGreaterThan(1);
    expect(palette.length).toBeLessThanOrEqual(8);
    expect(labels.every((label) => label > 0)).toBe(true);
  });
  test('a trace of a similar shade is dirt of the image, a real part of the design is not', () => {
    const shade: Color = [252, 184, 74];
    const dirt = (size: number): Shape[] => [
      [YELLOW, inBox(20, 20, 280, 280)],
      [shade, inBox(100, 100, 100 + size, 110)],
    ];
    expect(separate(picture(300, dirt(40)), { scale: SCALE }).palette).toEqual(['#fac81e']);
    const real: Shape[] = [face[0]!, [shade, inDisc(150, 150, 50)]];
    expect(separate(picture(300, real), { scale: SCALE }).palette).toHaveLength(2);
  });
  test('what counts as a speck can be chosen', () => {
    const dust: Shape = [RED, inDisc(100, 150, 3)];
    const parts = separate(picture(300, [face[0]!, dust]), { scale: SCALE, speck: 0.3 });
    expect(parts.labels[150 * 300 + 100]).toBe(2);
  });
  test('a strip of the background along the edge of a photo can be dropped', () => {
    const sign: Shape[] = [
      [YELLOW, inBox(0, 0, 300, 300)],
      [BLACK, inBox(0, 0, 300, 4)],
      [BLACK, inBox(40, 40, 260, 48)],
    ];
    const count = (edge: number) =>
      separate(picture(300, sign), { scale: SCALE, edge }).labels.reduce((n, l) => n + Number(l === 2), 0);
    expect(count(0)).toBe(4 * 300 + 220 * 8);
    expect(count(0.5)).toBe(220 * 8);
  });
  test('nothing to see gives no colors', () => {
    expect(separate(picture(50, []), { scale: 1 }).palette).toEqual([]);
  });
});

describe('colors that are joined by hand', () => {
  const shade: Color = [255, 130, 40];
  const parts = separate(
    picture(300, [
      [YELLOW, inBox(50, 50, 150, 250)],
      [shade, inBox(150, 50, 250, 250)],
      [BLACK, inDisc(100, 100, 20)],
    ]),
    { scale: SCALE },
  );
  const [yellow, orange, black] = parts.palette as [string, string, string];
  test('become one shape in the color that was chosen, without a seam', () => {
    const joined = joinColors(parts, [{ color: orange, into: yellow }]);
    expect(joined.palette).toEqual([yellow, black]);
    const [both, eye] = layerPaths(joined, [1, 2], { scale: SCALE, overlap: 0 });
    // One outer line, and the hole for the black.
    expect(both).toHaveLength(2);
    expectArea(both!, 400 - Math.PI * 4);
    expectArea(eye!, Math.PI * 4);
  });
  test('the other way round it gets the other color, and the picture itself does not change', () => {
    const before = parts.labels.slice();
    expect(joinColors(parts, [{ color: yellow, into: orange }]).palette).toEqual([orange, black]);
    expect(parts.labels).toEqual(before);
  });
  test('colors that are no longer in the design are ignored', () => {
    expect(joinColors(parts, [{ color: '#123456', into: yellow }])).toEqual(parts);
    expect(joinColors(parts, [{ color: yellow, into: '#123456' }])).toEqual(parts);
  });
});

describe('layers', () => {
  test('lie side by side without overlap, and together cover the design', () => {
    const [yellow, black] = cut(face, 0);
    expectArea(yellow!, Math.PI * (100 - 16));
    expectArea(black!, Math.PI * 16);
  });
  test('the lower one goes on below the upper one, by the overlap', () => {
    const [yellow, black] = cut(face, 1);
    expectArea(yellow!, Math.PI * (100 - 9));
    expectArea(black!, Math.PI * 16);
    const hole = yellow!.toSorted((a, b) => areaOf(a) - areaOf(b))[0]!;
    // The overlap is counted in whole pixels of 0.1 mm.
    for (const [x, y] of hole.pts) expect(Math.abs(Math.hypot(x - 15, y - 15) - 3)).toBeLessThan(0.15);
  });
  test('the outer edge of the design stays where it was', () => {
    const shapes: Shape[] = [
      [YELLOW, inBox(50, 50, 150, 250)],
      [BLACK, inBox(150, 50, 250, 250)],
    ];
    const [yellow, black] = cut(shapes, 1).map(bounds);
    expect(yellow!.x).toBeCloseTo(5, 1);
    expect(yellow!.y).toBeCloseTo(5, 1);
    expect(yellow!.w).toBeCloseTo(11, 1);
    expect(yellow!.h).toBeCloseTo(20, 1);
    expect(black!.x).toBeCloseTo(15, 1);
    expect(black!.w).toBeCloseTo(10, 1);
  });
  test('a slanted edge stays straight, without the steps of the pixels', () => {
    const [slanted] = cut([[RED, (x, y) => x > 40 && y > 40 && (x - 40) / 230 + (y - 40) / 97 < 1]], 1);
    expect(slanted).toHaveLength(1);
    expect(slanted![0]!.pts.length).toBeLessThan(30);
    expectArea(slanted!, (23 * 9.7) / 2);
  });
  test('another order changes which one goes on', () => {
    const [black, yellow] = cut(face, 1, [2, 1]);
    expectArea(yellow!, Math.PI * (100 - 16));
    expectArea(black!, Math.PI * 25);
  });
  test('a hole narrower than the overlap on both sides closes', () => {
    const [yellow] = cut([face[0]!, [BLACK, inDisc(150, 150, 9)]], 1);
    expect(yellow).toHaveLength(1);
  });
  test('nothing is added where colors only touch at a corner', () => {
    const [yellow] = cut(
      [
        [YELLOW, inBox(50, 50, 150, 150)],
        [RED, inBox(150, 150, 250, 250)],
      ],
      1,
    );
    expect(yellow).toHaveLength(1);
    expectArea(yellow!, 100);
  });
  test('no sliver is left open between two overlaps that almost meet', () => {
    const [yellow] = cut([face[0]!, [BLACK, inBox(90, 140, 210, 162)]], 1);
    expect(yellow).toHaveLength(1);
    const wide = cut([face[0]!, [BLACK, inBox(90, 140, 210, 170)]], 1)[0]!;
    expect(wide).toHaveLength(2);
  });
  test('a color that is not cut is left open, and nothing goes on below it', () => {
    const [yellow, ...rest] = cut(face, 1, [1]);
    expect(rest).toEqual([]);
    expectArea(yellow!, Math.PI * (100 - 16));
  });
  test('the overlap does not jump over a gap', () => {
    // Red on yellow, and another red just beside the yellow with the shirt between them.
    const shapes: Shape[] = [
      [YELLOW, inBox(50, 50, 100, 250)],
      [RED, inBox(100, 50, 104, 250)],
      [RED, inBox(108, 50, 200, 250)],
    ];
    const [yellow] = cut(shapes, 2);
    expect(bounds(yellow!).w).toBeCloseTo(5.4, 1);
  });
});
