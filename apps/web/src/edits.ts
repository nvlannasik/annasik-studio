import {
  type ColorShape,
  type Curve,
  type Letter,
  lettersIn,
  linesAround,
  moveNodes,
  type Point,
  stackOf,
} from '@jinka/core';

/** Which node of which curve of which shape, such as "3.0.12". */
export type NodeKey = string;
export const keyOf = (shape: number, curve: number, node: number): NodeKey => `${shape}.${curve}.${node}`;
export const placesIn = (key: NodeKey) => key.split('.').map(Number) as [number, number, number];

/** Every node of some shapes. */
export const nodesOf = (shapes: ColorShape[], picked: number[]): NodeKey[] =>
  picked.flatMap((s) => (shapes[s]?.curves ?? []).flatMap((curve, c) => curve.map((_, n) => keyOf(s, c, n))));
/** Undo can take away what was picked. */
export const existing = (shapes: ColorShape[], keys: NodeKey[]) =>
  keys.filter((key) => {
    const [s, c, n] = placesIn(key);
    return shapes[s]?.curves[c]?.[n] !== undefined;
  });

/** A shape whose outer curve is gone is gone. A hole can go without it. */
export function changeCurves(
  shapes: ColorShape[],
  keys: NodeKey[],
  change: (curve: Curve, picked: ReadonlySet<number>) => Curve | null,
): ColorShape[] {
  const picked = new Map<string, Set<number>>();
  for (const key of keys) {
    const [s, c, n] = placesIn(key);
    const nodes = picked.get(`${s}.${c}`) ?? new Set();
    picked.set(`${s}.${c}`, nodes.add(n));
  }
  return shapes.flatMap((shape, s) => {
    if (!shape.curves.some((_, c) => picked.has(`${s}.${c}`))) return [shape];
    const curves = shape.curves.map((curve, c) => {
      const nodes = picked.get(`${s}.${c}`);
      return nodes ? change(curve, nodes) : curve;
    });
    return curves[0] ? [{ ...shape, curves: curves.filter((curve) => curve !== null) }] : [];
  });
}

export const moveShapes = (shapes: ColorShape[], picked: number[], by: Point): ColorShape[] =>
  changeCurves(shapes, nodesOf(shapes, picked), (curve, nodes) => moveNodes(curve, nodes, by));

/** An O without its inside is no O, so that is picked along. The roots are what is picked for itself. */
export function withHoles(shapes: ColorShape[], picked: number[]): { roots: number[]; all: number[] } {
  const stack = stackOf(shapes);
  const inner = new Set(picked.flatMap((s) => stack[s]!.holes));
  return {
    roots: picked.filter((s) => !inner.has(s)),
    all: [...new Set([...picked, ...inner])].sort((a, b) => a - b),
  };
}

/** A line of letters, each with its holes. */
export function lettersOf(shapes: ColorShape[], roots: number[]): Letter[] {
  const stack = stackOf(shapes);
  return lettersIn(
    roots.map((root) => [root, ...stack[root]!.holes].flatMap((s) => linesAround(shapes[s]!.curves))),
  );
}

/** What shows through a hole changes with what it shows. */
export function paintShapes(shapes: ColorShape[], roots: number[], color: string): ColorShape[] {
  const stack = stackOf(shapes);
  const painted = new Set(roots);
  // From the lowest up, so a hole in a hole comes after it.
  stack.forEach(({ below }, s) => {
    const shown = stack[below]?.below ?? -1;
    if (painted.has(shown) && shapes[shown]!.color === shapes[s]!.color) painted.add(s);
  });
  return shapes.map((shape, s) => (painted.has(s) ? { ...shape, color } : shape));
}
