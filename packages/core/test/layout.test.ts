import { describe, expect, test } from 'vitest';
import {
  bounds,
  copyPlaces,
  findSpot,
  flowPlaces,
  type LayoutItem,
  layout,
  mirrorItems,
  type Path,
  placePaths,
  runsOver,
} from '../src';

/** An L shape, so that a wrong turn or a missing mirror shows. */
const shape: Path = {
  closed: true,
  pts: [
    [0, 0],
    [4, 0],
    [4, 6],
    [10, 6],
    [10, 20],
    [0, 20],
  ],
};
const item = (change: Partial<LayoutItem> = {}): LayoutItem => ({
  paths: [shape],
  width: 10,
  height: 20,
  rotate: 0,
  across: 0,
  along: 0,
  ...change,
});
const plain = { mirror: false, copies: 1, gap: 3, margin: 5 };

test('each object has its own place, size and turn', () => {
  const [small, large] = layout(
    [item({ width: 20, height: 40 }), item({ rotate: 90, across: 30, along: 7 })],
    plain,
    500,
  );
  // The smaller one is cut first, whichever object it belongs to.
  expect(bounds([small!])).toEqual({ x: 35, y: 12, w: 20, h: 10 });
  expect(bounds([large!])).toEqual({ x: 5, y: 5, w: 20, h: 40 });
});

test('shapes of the same size are cut in the order of the objects, each hole still before its outline', () => {
  const round = (r: number): Path => ({
    closed: true,
    pts: Array.from({ length: 40 }, (_, i) => {
      const a = (i / 20) * Math.PI;
      return [30 + r * Math.cos(a), 20 + 0.6 * r * Math.sin(a)] as [number, number];
    }),
  });
  // Nine stickers in rows of two, at places where adding them up leaves noise in the area.
  const places = Array.from({ length: 9 }, (_, i) => ({
    across: 15.3 + (i % 2) * 89.1,
    along: 20.7 + Math.floor(i / 2) * 57.3,
  }));
  const stickers = places.map((place) =>
    item({ paths: [round(20), round(5)], width: 53.5, height: 85.1, rotate: 90, ...place }),
  );
  const middles = layout(stickers, { ...plain, margin: 0 }, 500).map((path) => {
    const { x, y, w, h } = bounds([path]);
    return [x + w / 2, y + h / 2];
  });
  const wanted = places.map(({ across, along }) =>
    [across + 85.1 / 2, along + 53.5 / 2].map((mm) => expect.closeTo(mm, 3)),
  );
  expect(middles).toEqual([...wanted, ...wanted]);
});

test('copies repeat all objects together', () => {
  const items = [item(), item({ across: 15 })];
  const paths = layout(items, { ...plain, copies: 3 }, 65);
  // One set is 25 wide: two fit beside each other in 65, the third starts a new row.
  expect(paths.map((p) => bounds([p])).map(({ x, y }) => [x, y])).toEqual([
    [5, 5],
    [20, 5],
    [33, 5],
    [48, 5],
    [5, 28],
    [20, 28],
  ]);
});

test('what is only printed is not cut, but keeps its room between the copies', () => {
  const items = [item(), item({ across: 15, printOnly: true })];
  const paths = layout(items, { ...plain, copies: 2 }, 65);
  expect(paths.map((p) => bounds([p]).x)).toEqual([5, 33]);
});

test('lines that belong to an object are placed like the object itself', () => {
  const turned = item({ rotate: 30, across: 12, along: 7, width: 25, height: 50 });
  const [cut] = layout([turned], { ...plain, mirror: true, margin: 0 }, 500);
  expect(placePaths(turned, turned.paths, true)).toEqual([cut]);
  // A part of the object, placed by the box of the whole.
  const part: Path = { closed: true, pts: shape.pts.slice(1, 4) };
  expect(placePaths(turned, [part], true)[0]!.pts).toEqual(cut!.pts.slice(1, 4));
});

test('copies count columns from where the objects are, not from the margin', () => {
  const paths = layout([item({ across: 40 })], { ...plain, copies: 2 }, 60);
  expect(bounds(paths)).toEqual({ x: 45, y: 5, w: 10, h: 43 });
});

test('copies keep the margin on the other side too', () => {
  const across = (width: number) =>
    Math.max(...layout([item()], { ...plain, copies: 3 }, width).map((p) => bounds([p]).x));
  // Three of 10 and two gaps are 36. The blade offset would cross an edge right beside the last one.
  expect(across(46)).toBe(31);
  expect(across(45)).toBe(18);
});

describe('mirroring', () => {
  const items = [0, 90, 180, 270].map((rotate, i) => item({ rotate, across: 12 + i * 25, along: i * 4 }));
  test('turns the whole design into its mirror image, in the same place', () => {
    const before = layout(items, plain, 500);
    const after = layout(mirrorItems(items), { ...plain, mirror: true }, 500);
    const box = bounds(before);
    expect(bounds(after)).toEqual(box);
    before.forEach((path, i) => {
      path.pts.forEach(([x, y], j) => {
        expect(after[i]!.pts[j]![0]).toBeCloseTo(2 * box.x + box.w - x, 9);
        expect(after[i]!.pts[j]![1]).toBeCloseTo(y, 9);
      });
    });
  });
  test('twice gives the original', () => {
    expect(mirrorItems(mirrorItems(items))).toEqual(items);
  });
});

describe('a new object', () => {
  const size = { width: 30, height: 10, rotate: 0 as const };
  test('starts at the corner when it is the first', () => {
    expect(findSpot([], size, 3, 100)).toEqual({ across: 0, along: 0 });
  });
  test('goes beside the others when the material is wide enough', () => {
    expect(findSpot([item()], size, 3, 43)).toEqual({ across: 13, along: 0 });
  });
  test('goes behind the others when it is not', () => {
    expect(findSpot([item({ along: 2 })], size, 3, 42)).toEqual({ across: 0, along: 25 });
  });
});

test('what is hidden is not cut, and does not push the copies apart', () => {
  const shown = item();
  const options = { mirror: false, gap: 3, margin: 5, copies: 2 };
  expect(layout([shown, item({ across: 100, hidden: true })], options, 500)).toEqual(
    layout([shown], options, 500),
  );
  expect(copyPlaces([item({ hidden: true })], options, 500)).toHaveLength(2);
  expect(copyPlaces([item({ hidden: true })], options, 500)[0]).toEqual([0, 0]);
});

test('the edge of a box runs over what it only partly surrounds', () => {
  const box = { x: 10, y: 10, w: 100, h: 50 };
  const at = (x: number, y: number, w = 20, h = 20) => runsOver(box, { x, y, w, h });
  expect(at(0, 20)).toBe(true);
  expect(at(50, 50)).toBe(true);
  // Reaches over both sides, or over everything.
  expect(at(0, 20, 200)).toBe(true);
  expect(at(0, 0, 200, 200)).toBe(true);
  // Inside, outside, and against it on either side.
  expect(at(50, 25)).toBe(false);
  expect(at(200, 20)).toBe(false);
  expect(at(110, 20)).toBe(false);
  expect(at(10, 10)).toBe(false);
});

test('things of different sizes follow each other, and go on behind the tallest when the row is full', () => {
  const sizes = [
    { w: 40, h: 10 },
    { w: 30, h: 20 },
    { w: 50, h: 10 },
    { w: 200, h: 10 },
    { w: 10, h: 10 },
  ];
  expect(flowPlaces(sizes, 5, 100)).toEqual([
    [0, 0],
    [45, 0],
    [0, 25],
    // Too wide for any row, so it has one of its own.
    [0, 40],
    [0, 55],
  ]);
  expect(flowPlaces([], 5, 100)).toEqual([]);
});
