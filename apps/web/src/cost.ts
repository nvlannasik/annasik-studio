export interface Prices {
  /** Of the material, for every mm along the feed. */
  perMm: number;
  /** Of the blank item, such as a shirt. */
  item: number;
  /** Of the work, the ink and so on for one item. */
  other: number;
  /** On top of the cost, in percent. */
  profit: number;
}

/** `lengths` is how much of each material is used, in mm. */
export function costOf(lengths: number[], pieces: number, { perMm, item, other, profit }: Prices) {
  const materials = lengths.map((mm) => mm * perMm);
  const items = pieces * item;
  const others = pieces * other;
  const total = materials.reduce((sum, cost) => sum + cost, items + others);
  const each = total / pieces;
  return { materials, items, others, total, each, price: each * (1 + profit / 100) };
}
