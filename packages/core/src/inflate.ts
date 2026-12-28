type Place = readonly [number, number];

/** Points in the units of the grid, with z towards the viewer. */
export interface Surface {
  at: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
}
interface Outline {
  /** How much of each cell is covered, from 0 to 1. */
  cover: Float32Array;
  width: number;
  height: number;
}
interface BodyOptions {
  /**
   * Lines along the outline where the body goes on, such as the hem of a shirt. Elsewhere front and back meet. The
   * depth is only exact a few cells away from them, so draw the body a little longer and cut it.
   */
  openings: readonly (readonly Place[])[];
  /** Polygons that are cut out after that. Their edges are as sharp as they are given. */
  cutFront: readonly (readonly Place[])[];
  cutBack: readonly (readonly Place[])[];
  /** 1 is as deep as it is wide. */
  depth: number;
}

/** How close to an opening the outline belongs to it, in cells. */
const NEAR = 2.5;

/**
 * Blows up an outline into a body, front and back. The square of its depth is the solution of a Poisson equation, which
 * makes a circle out of a strip, and has no seams where narrow and wide parts meet.
 */
export function inflate(
  { cover, width, height }: Outline,
  { openings, cutFront, cutBack, depth }: BodyOptions,
): { front: Surface; back: Surface } {
  const bulge = solve(cover, width, height, (x, y) => openings.some((line) => distanceTo(line, x, y) < NEAR));
  const surface = (holes: BodyOptions['cutFront'], side: 1 | -1) =>
    build(cutOut(cover, width, height, holes), cover, bulge, width, height, depth, side);
  return { front: surface(cutFront, 1), back: surface(cutBack, -1) };
}

function distanceTo(line: readonly Place[], x: number, y: number): number {
  let least = Number.POSITIVE_INFINITY;
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1]!, line[i]!];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return least;
}

/** Without what is in the holes, to a fraction of a cell. */
function cutOut(cover: Float32Array, width: number, height: number, holes: readonly (readonly Place[])[]) {
  const cut = cover.slice();
  for (const hole of holes) {
    const ring = [...hole, hole[0]!];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!cut[i]) continue;
        let isInside = false;
        for (let n = 1; n < ring.length; n++) {
          const [[ax, ay], [bx, by]] = [ring[n - 1]!, ring[n]!];
          if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) isInside = !isInside;
        }
        const away = distanceTo(ring, x, y) * (isInside ? -1 : 1);
        cut[i] = Math.min(cut[i]!, Math.max(0, Math.min(1, 0.5 + away / 4)));
      }
  }
  return cut;
}

/** Zero beside the outline, except at the openings, where it goes on as it is. */
function solve(
  cover: Float32Array,
  width: number,
  height: number,
  isOpen: (x: number, y: number) => boolean,
): Float32Array {
  const isIn = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && cover[y * width + x]! >= 0.5;
  const cells: number[] = [];
  /** For each cell its four neighbours, or the cell itself where there is none. */
  const beside: number[] = [];
  /** How strongly the cell is held back. More when the outline is close, which is what keeps slanted sides smooth. */
  const weights: number[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!isIn(x, y)) continue;
      const i = y * width + x;
      let weight = 0;
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const) {
        const isNext = isIn(nx, ny);
        beside.push(isNext ? ny * width + nx : i);
        if (isNext) weight += 1;
        else if (!isOpen(nx, ny)) {
          const isOnGrid = nx >= 0 && ny >= 0 && nx < width && ny < height;
          const other = isOnGrid ? cover[ny * width + nx]! : 0;
          weight += 1 / Math.max(0.05, (cover[i]! - 0.5) / (cover[i]! - other));
        }
      }
      cells.push(i);
      weights.push(weight);
    }
  const h = new Float32Array(width * height);
  // Overrelaxation. Three times the longest side is enough for what can be seen.
  const longest = Math.max(width, height);
  const relax = 2 / (1 + Math.sin(Math.PI / (2 * longest)));
  for (let n = 0; n < 3 * longest; n++)
    for (let c = 0; c < cells.length; c++) {
      const i = cells[c]!;
      let sum = 1;
      for (let k = c * 4; k < c * 4 + 4; k++) if (beside[k] !== i) sum += h[beside[k]!]!;
      if (weights[c]) h[i]! += relax * (sum / weights[c]! - h[i]!);
    }
  return h;
}

/** Marching squares, with points exactly on the outline. */
function build(
  cover: Float32Array,
  /** Before the holes were cut. */
  whole: Float32Array,
  bulge: Float32Array,
  width: number,
  height: number,
  depth: number,
  side: 1 | -1,
): Surface {
  const at: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const known = new Map<number, number>();
  const isIn = (i: number) => cover[i]! >= 0.5;
  // Beside the outline there is no value, so the slope is taken from the side that has one.
  const slope = (i: number, step: number) => {
    const [before, after] = [bulge[i - step] ?? 0, bulge[i + step] ?? 0];
    if (before && after) return (after - before) / 2;
    return before ? bulge[i]! - before : after ? after - bulge[i]! : 0;
  };
  /** `t` is how far it is from the first cell to the second. */
  const add = (key: number, i: number, j = i, t = 0) => {
    const old = known.get(key);
    if (old !== undefined) return old;
    const mix = (value: (cell: number) => number) => value(i) * (1 - t) + value(j) * t;
    // At the outline itself front and back meet.
    const isInWhole = whole[i]! >= 0.5 && whole[j]! >= 0.5;
    const z = isInWhole ? depth * Math.sqrt(2 * mix((cell) => bulge[cell]!)) : 0;
    const from = isInWhole ? mix : (value: (cell: number) => number) => value(isIn(i) ? i : j);
    // Of the surface z² = 2 · depth² · bulge.
    const normal = [
      -depth * depth * from((cell) => slope(cell, 1)),
      -depth * depth * from((cell) => slope(cell, width)),
      z * side,
    ];
    const length = Math.hypot(...normal);
    const id = at.length / 3;
    at.push(
      mix((cell) => cell % width),
      mix((cell) => Math.floor(cell / width)),
      z * side,
    );
    normals.push(...(length ? normal.map((n) => n / length) : [0, 0, side]));
    known.set(key, id);
    return id;
  };
  const inner = (i: number) => add(i * 3, i);
  /** Between two cells beside or below each other, of which one is outside. */
  const edge = (i: number, j: number) => {
    const [a, b] = [Math.min(i, j), Math.max(i, j)];
    return add(a * 3 + (b === a + 1 ? 1 : 2), a, b, (cover[a]! - 0.5) / (cover[a]! - cover[b]!));
  };
  for (let y = 0; y < height - 1; y++)
    for (let x = 0; x < width - 1; x++) {
      const i = y * width + x;
      const corners = [i, i + 1, i + width + 1, i + width];
      const ring: number[] = [];
      corners.forEach((corner, k) => {
        const next = corners[(k + 1) % 4]!;
        if (isIn(corner)) ring.push(inner(corner));
        if (isIn(corner) !== isIn(next)) ring.push(edge(corner, next));
      });
      // Counterclockwise as seen from outside, with y down.
      for (let k = 2; k < ring.length; k++)
        index.push(ring[0]!, ...(side === 1 ? [ring[k]!, ring[k - 1]!] : [ring[k - 1]!, ring[k]!]));
    }
  return { at: new Float32Array(at), normals: new Float32Array(normals), index: new Uint32Array(index) };
}
