import { expect, test } from 'vitest';
import { costOf } from '../src/cost';

const prices = { perMm: 70_000 / 1000, item: 35_000, other: 10_000, profit: 40 };

test('an order costs its material, the blank items and the work', () => {
  const cost = costOf([900, 1200], 12, prices);
  expect(cost.materials).toEqual([63_000, 84_000]);
  expect(cost.items).toBe(420_000);
  expect(cost.others).toBe(120_000);
  expect(cost.total).toBe(687_000);
  expect(cost.each).toBe(57_250);
  expect(cost.price).toBeCloseTo(80_150);
});

test('without prices an order costs nothing, and without material only the rest', () => {
  expect(costOf([900], 3, { perMm: 0, item: 0, other: 0, profit: 40 }).price).toBe(0);
  expect(costOf([], 2, prices).each).toBe(45_000);
});
