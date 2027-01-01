import { describe, expect, test } from 'vitest';
import {
  bounds,
  type Curve,
  type Field,
  fitCurve,
  type Point,
  parsePath,
  toPathData,
  traceField,
} from '../src';

/** The line around a shape as it comes out of an image: in steps of a pixel, softened a little. */
function traced(size: number, isIn: (x: number, y: number) => boolean): Point[] {
  const field: Field = { values: new Float32Array(size * size), width: size, height: size };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (const dy of [-1, 0, 1])
        for (const dx of [-1, 0, 1]) if (isIn(x + dx, y + dy)) sum += (2 - Math.abs(dx)) * (2 - Math.abs(dy));
      field.values[y * size + x] = sum / 16;
    }
  return traceField(field, 0.5)[0]!.pts;
}
const flat = (curve: Curve) => parsePath(toPathData([curve]), 0.01)[0]!;
const farthest = (pts: Point[], away: (p: Point) => number) => Math.max(...pts.map(away));

describe('a curve through traced points', () => {
  test('a circle becomes a few smooth nodes', () => {
    const curve = fitCurve(
      traced(200, (x, y) => Math.hypot(x - 100, y - 100) <= 70),
      1,
    );
    expect(curve.length).toBeLessThanOrEqual(8);
    expect(curve.every((node) => node.isSmooth)).toBe(true);
    expect(farthest(flat(curve).pts, ([x, y]) => Math.abs(Math.hypot(x - 100, y - 100) - 70))).toBeLessThan(
      1,
    );
  });
  test('a box becomes four sharp corners with straight lines between them', () => {
    const curve = fitCurve(
      traced(100, (x, y) => x >= 20 && x < 80 && y >= 30 && y < 70),
      1,
    );
    expect(curve).toHaveLength(4);
    expect(curve.some((node) => node.isSmooth)).toBe(false);
    for (const { at, before, after } of curve) {
      expect(before).toEqual(at);
      expect(after).toEqual(at);
    }
    // The corners are not rounded by the image.
    const { x, y, w, h } = bounds([flat(curve)]);
    for (const [found, real] of [
      [x, 19.5],
      [y, 29.5],
      [w, 60],
      [h, 40],
    ])
      expect(Math.abs(found! - real!)).toBeLessThan(0.1);
  });
  test('a slanted line stays straight, however it is made of pixels', () => {
    const curve = fitCurve(
      traced(200, (x, y) => y < 90 && y > 30 + x * 0.37 && x > 20),
      1,
    );
    expect(curve).toHaveLength(3);
  });
  test('a half circle has two corners and a smooth side', () => {
    const curve = fitCurve(
      traced(200, (x, y) => Math.hypot(x - 100, y - 100) <= 70 && y >= 100),
      1,
    );
    expect(curve.filter((node) => !node.isSmooth)).toHaveLength(2);
    expect(
      farthest(flat(curve).pts, ([x, y]) => (y > 103 ? Math.abs(Math.hypot(x - 100, y - 100) - 70) : 0)),
    ).toBeLessThan(1);
  });
  test('it never leaves the points by more than it may', () => {
    // A flower: no part of it is a circle or a line.
    const radius = (angle: number) => 60 + 15 * Math.sin(5 * angle);
    const pts = traced(200, (x, y) => Math.hypot(x - 100, y - 100) <= radius(Math.atan2(y - 100, x - 100)));
    const line = flat(fitCurve(pts, 1)).pts;
    const awayFromLine = ([x, y]: Point) => Math.min(...line.map(([a, b]) => Math.hypot(a - x, b - y)));
    expect(farthest(pts, awayFromLine)).toBeLessThan(1.5);
    expect(fitCurve(pts, 1).length).toBeLessThan(40);
  });
  test('smoother takes less nodes', () => {
    const wavy = traced(300, (x, y) => x > 30 && x < 270 && y > 40 + 1.5 * Math.sin(x / 4) && y < 200);
    expect(fitCurve(wavy, 3).length).toBeLessThan(fitCurve(wavy, 0.5).length);
    expect(fitCurve(wavy, 3).length).toBeLessThan(8);
  });
  test('a tiny loop is still a loop', () => {
    const curve = fitCurve(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      1,
    );
    expect(curve.length).toBeGreaterThan(1);
    expect(flat(curve).pts.every((p) => p.every(Number.isFinite))).toBe(true);
  });
});
