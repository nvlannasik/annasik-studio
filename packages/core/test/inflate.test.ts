import { describe, expect, test } from 'vitest';
import { inflate, type Surface } from '../src';

/** A tube seen from the side: 40 wide and 100 high, open at the top and the bottom. */
const SIZE = { width: 80, height: 120 };
const tube = new Float32Array(SIZE.width * SIZE.height).map((_, i) => {
  const [x, y] = [i % SIZE.width, Math.floor(i / SIZE.width)];
  return x >= 20 && x < 60 && y >= 10 && y < 110 ? 1 : 0;
});
const TOP = [
  [20, 9.5],
  [60, 9.5],
] as const;
const BOTTOM = [
  [20, 109.5],
  [60, 109.5],
] as const;
type Line = readonly (readonly [number, number])[];
const box = (x0: number, y0: number, x1: number, y1: number): Line => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
/** Cut straight, a little inside of both ends. */
const ENDS = [box(-9, -9, 99, 14.3), box(-9, 105.6, 99, 199)];
const shape = (openings: Line[], cutFront = ENDS, cutBack = ENDS) =>
  inflate({ ...SIZE, cover: tube }, { openings, cutFront, cutBack, depth: 1 });
const points = ({ at }: Surface) =>
  Array.from({ length: at.length / 3 }, (_, i) => [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!] as const);
/** How far the surface comes forward near a place. */
const depthAt = (surface: Surface, x: number, y: number) => {
  const near = points(surface).toSorted(
    (a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y),
  );
  return near[0]![2];
};

describe('an outline becomes a body', () => {
  const { front, back } = shape([TOP, BOTTOM]);
  test('that is round, and as deep as it is wide', () => {
    expect(depthAt(front, 39.5, 60)).toBeGreaterThan(18.5);
    expect(depthAt(front, 39.5, 60)).toBeLessThan(21);
    // On a circle: at half of the radius it is still 87% as deep.
    expect(depthAt(front, 49.5, 60) / depthAt(front, 39.5, 60)).toBeCloseTo(0.87, 1);
    expect(depthAt(back, 39.5, 60)).toBeCloseTo(-depthAt(front, 39.5, 60), 5);
  });
  test('whose sides close, and whose openings stay as wide as the rest', () => {
    const sides = points(front).filter(([x, y]) => x < 19.6 && y > 20 && y < 100);
    expect(sides.length).toBeGreaterThan(20);
    for (const [, , z] of sides) expect(z).toBe(0);
    expect(depthAt(front, 39.5, 105.6)).toBeGreaterThan(18);
    expect(depthAt(front, 39.5, 14.3)).toBeGreaterThan(18);
    // Straight, also in the corners.
    const hem = points(front).filter(([, y]) => y > 105.2);
    expect(hem.length).toBeGreaterThan(35);
    for (const [, y] of hem) expect(y).toBeCloseTo(105.6, 1);
  });
  test('that is closed where it has no opening', () => {
    expect(depthAt(shape([TOP], [], []).front, 39.5, 109.5)).toBe(0);
  });
  test('with normals that point outwards', () => {
    const at = points(front);
    at.forEach(([x], i) => {
      const [nx, ny, nz] = front.normals.subarray(i * 3, i * 3 + 3);
      expect(Math.hypot(nx!, ny!, nz!)).toBeCloseTo(1, 4);
      expect(nz).toBeGreaterThanOrEqual(0);
      if (x < 30) expect(nx).toBeLessThan(0);
      if (x > 50) expect(nx).toBeGreaterThan(0);
    });
  });
  test('and every triangle uses points that exist', () => {
    for (const { at, index } of [front, back]) {
      expect(index.length % 3).toBe(0);
      expect(Math.max(...index)).toBe(at.length / 3 - 1);
    }
  });
});

test('a hole in the front shows the inside of the back', () => {
  const { front, back } = shape([TOP, BOTTOM], [...ENDS, box(30, -9, 50, 20.2)]);
  const inHole = (surface: Surface) => points(surface).filter(([x, y]) => x > 31 && x < 49 && y < 20).length;
  expect(inHole(front)).toBe(0);
  expect(inHole(back)).toBeGreaterThan(50);
  // Its edge stands out like the cloth around it.
  expect(depthAt(front, 40, 20)).toBeGreaterThan(17);
});

test('a slanted side is smooth, not stepped like the grid', () => {
  const size = { width: 80, height: 120 };
  /** Leans by 1 cell in 7, with exact cover at both sides. */
  const cover = new Float32Array(size.width * size.height).map((_, i) => {
    const [x, y] = [i % size.width, Math.floor(i / size.width)];
    const left = 15 + y / 7;
    return Math.max(0, Math.min(1, x + 0.5 - left)) * Math.max(0, Math.min(1, left + 36 - x + 0.5));
  });
  const line = (y: number) => [
    [10, y],
    [75, y],
  ];
  const { front } = inflate(
    { ...size, cover },
    { openings: [line(-0.5), line(119.5)] as never, cutFront: [], cutBack: [], depth: 1 },
  );
  // Close to the side, where steps would show, the depth only depends on the distance to it.
  const beside = points(front)
    .map(([x, y, z]) => [x - 15 - y / 7, y, z] as const)
    .filter(([away, y]) => away > 0.2 && away < 4 && y > 25 && y < 95);
  expect(beside.length).toBeGreaterThan(150);
  for (const [away, , z] of beside) expect(Math.abs(z - Math.sqrt(away * (36.4 - away)))).toBeLessThan(0.45);
});
