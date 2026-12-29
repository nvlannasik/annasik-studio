import { expect, test } from 'vitest';
import { LONGER, loosen, tighten, WIDER } from '../src/oversize';

test('an oversize shirt is wider and longer, but its collar is not', () => {
  // The front of the collar, and its side.
  expect(loosen([0, 243])).toEqual([0, 243]);
  expect(loosen([75, 270])).toEqual([75, 270]);
  // Across the chest, both sides alike.
  const [x, y] = loosen([160, 40]);
  expect(x).toBeCloseTo(160 * WIDER, 0);
  expect(loosen([-160, 40])).toEqual([-x, y]);
  // From the collar to the hem.
  expect(270 - loosen([0, -307])[1]).toBeCloseTo((270 + 307) * LONGER, 0);
});
test('the sleeves get longer still', () => {
  const [x, y] = loosen([299, 100]);
  expect(x).toBeGreaterThan(299 * WIDER + 10);
  expect(y).toBeLessThan(270 - (270 - 100) * LONGER - 10);
});
test('the hem does not follow the sleeves', () => {
  const [x, y] = loosen([177, -300]);
  expect(x).toBeCloseTo(177 * WIDER, 5);
  expect(y).toBeCloseTo(270 - 570 * LONGER, 5);
});
test('every place on an oversize shirt can be found on the other one', () => {
  for (const at of [
    [0, 243],
    [120, 200],
    [-190, 250],
    [299, 100],
    [-200, 24],
    [165, 60],
    [100, -300],
  ] as [number, number][]) {
    const [x, y] = tighten(loosen(at));
    expect(x).toBeCloseTo(at[0], 0);
    expect(y).toBeCloseTo(at[1], 0);
  }
});
