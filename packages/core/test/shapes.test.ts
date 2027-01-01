import { describe, expect, test } from 'vitest';
import {
  bounds,
  type Path,
  parsePath,
  type Separation,
  shapesOf,
  shapesToSvg,
  toPathData,
  visibleLines,
} from '../src';

/** One letter per pixel for each color, `.` where nothing is, drawn `k` times as large. */
function labels(rows: string[], k = 20): Separation {
  const [width, height] = [rows[0]!.length * k, rows.length * k];
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      data[y * width + x] = '.ABCD'.indexOf(rows[Math.floor(y / k)]![Math.floor(x / k)]!);
  return { palette: ['#ffffff', '#0000ff', '#ff0000', '#00ff00'], labels: data, width, height };
}
const shapes = (rows: string[], to: { skipped?: number[] } = {}) =>
  shapesOf(labels(rows), { scale: 0.1, tolerance: 1, skipped: [], ...to });
const linesOf = (curves: Parameters<typeof toPathData>[0]) => parsePath(toPathData(curves), 0.01);
/** The color that is seen at a place in mm: that of the last shape that covers it. */
function seenAt(all: ReturnType<typeof shapes>, x: number, y: number) {
  const isIn = (lines: Path[]) => {
    let inside = false;
    for (const { pts } of lines)
      pts.forEach(([ax, ay], i) => {
        const [bx, by] = pts[(i + 1) % pts.length]!;
        if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
      });
    return inside;
  };
  return all.findLast(({ curves }) => isIn(linesOf(curves)))?.label ?? 0;
}
/** What is drawn looks like what was traced, a little away from the edges. */
function expectSame(rows: string[], skipped: number[] = []) {
  const all = shapes(rows, { skipped });
  rows.forEach((row, j) => {
    [...row].forEach((letter, i) => {
      const label = '.ABCD'.indexOf(letter);
      for (const [dx, dy] of [
        [0.1, 0.1],
        [0.5, 0.5],
        [0.9, 0.9],
        [0.1, 0.9],
      ] as const)
        expect(seenAt(all, 2 * (i + dx), 2 * (j + dy)), `${letter} at ${i},${j}`).toBe(
          skipped.includes(label) ? 0 : label,
        );
    });
  });
  return all;
}

const LETTER = ['BBBBBBB', 'BBAAABB', 'BBABABB', 'BBAAABB', 'BBBBBBB'];

describe('colored shapes', () => {
  test('lie on top of each other, so nothing is missing below a letter', () => {
    const [box, letter, inside] = expectSame(LETTER);
    expect([box!.label, letter!.label, inside!.label]).toEqual([2, 1, 2]);
    // The box has no hole for the letter, and the letter none for its inside.
    expect([box, letter, inside].map((shape) => shape!.curves.length)).toEqual([1, 1, 1]);
    expect(bounds(linesOf(box!.curves))).toMatchObject({ w: 14, h: 10 });
  });
  test('a color that is left out is a hole', () => {
    const all = expectSame(LETTER, [2]);
    expect(all).toHaveLength(1);
    expect(all[0]!.curves).toHaveLength(2);
  });
  test('a hole goes through everything that is around it', () => {
    const rows = ['CCCCCCCCC', 'CCBBBBBCC', 'CCBBABBCC', 'CCBBBBBCC', 'CCCCCCCCC'];
    const [outer, middle] = expectSame(rows, [1]);
    expect(outer!.curves).toHaveLength(2);
    expect(middle!.curves).toHaveLength(2);
  });
  test('beside each other the lower one goes on below the upper one, so no gap shows', () => {
    const [lower, upper] = expectSame(['AAAAB', 'AAAAB', 'AAAAB']);
    expect(upper!.label).toBe(2);
    expect(bounds(linesOf(upper!.curves)).x).toBeCloseTo(8, 1);
    const { x, w } = bounds(linesOf(lower!.curves));
    expect(x + w).toBeGreaterThan(8.3);
    expect(x + w).toBeLessThan(9);
  });
  test('three colors that meet, also where nothing is', () => {
    expectSame(['..AABB', '..AABB', 'CCAABB', 'CCCCBB', 'CC....']);
  });
  test('nothing at all gives no shapes', () => {
    expect(shapes(['..', '..'])).toEqual([]);
  });
});

describe('the lines to cut', () => {
  const visible = (rows: string[], skipped: number[] = []) =>
    visibleLines(shapes(rows, { skipped }).map(({ curves }) => linesOf(curves)));
  const length = (lines: Path[]) =>
    lines.reduce(
      (sum, { pts, closed }) =>
        sum +
        pts.reduce((s, [x, y], i) => {
          const next = pts[i + 1] ?? (closed ? pts[0]! : [x, y]);
          return s + Math.hypot(next[0]! - x, next[1]! - y);
        }, 0),
      0,
    );
  test('are all around when nothing hides them', () => {
    const lines = visible(LETTER);
    expect(lines).toHaveLength(3);
    expect(lines.every((line) => line.closed)).toBe(true);
    expect(length(lines)).toBeCloseTo(2 * (14 + 10) + 4 * 6 + 4 * 2, 0);
  });
  test('are not cut where another color hides them', () => {
    const lines = visible(['AAAAB', 'AAAAB', 'AAAAB']);
    // Around both, and the line between them once.
    expect(Math.abs(length(lines) - (2 * (10 + 6) + 6))).toBeLessThan(0.3);
    expect(
      Math.max(...lines.filter((l) => !l.closed).flatMap(({ pts }) => pts.map(([x]) => x))),
    ).toBeLessThan(8.1);
  });
  test('of a hole that goes through two colors there is one', () => {
    const rows = ['CCCCCCCCC', 'CCBBBBBCC', 'CCBBABBCC', 'CCBBBBBCC', 'CCCCCCCCC'];
    expect(Math.abs(length(visible(rows, [1])) - (2 * (18 + 10) + 2 * (10 + 6) + 8))).toBeLessThan(0.3);
  });
});

test('the SVG has its real size and only paths', () => {
  const svg = shapesToSvg(
    shapes(LETTER).map(({ label, curves }) => ({ color: label === 1 ? '#ffffff' : '#0000ff', curves })),
    { w: 14, h: 10 },
  );
  expect(svg).toMatch(
    /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="14mm" height="10mm" viewBox="0 0 14 10">/,
  );
  expect(svg.match(/<path fill-rule="evenodd" fill="#[0-9a-f]{6}" d="/g)).toHaveLength(3);
});
