import type { Point } from '@jinka/core';

/**
 * Makes the slim shirt an oversize one. It works on the 3D model seen from the front, in mm: x is 0 in the middle, and
 * y goes up. So the same can be done with a picture of it, and the seams stay closed.
 */
export const WIDER = 1.25;
export const LONGER = 1.1;
/** Where the collar is. It keeps its size, which lets the shoulders drop. */
export const NECK = { y: 270, from: 85, to: 200 };
/** Its place in the picture, so that it fits like the slim one: moved by this many mm, and then this much smaller. */
export const FIT = { scale: 0.84, up: 30 };
/** How much more the sleeves grow, in mm, along the arm. */
const SLEEVE = { extra: 55, across: 0.6, down: 0.8 };

const smooth = (from: number, to: number, n: number) => {
  const k = Math.max(0, Math.min(1, (n - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

/** From 0 on the collar to 1 on the rest of the shirt. */
export const looseness = ([x, y]: Point) => smooth(NECK.from, NECK.to, Math.hypot(x, y - NECK.y));

export function loosen([x, y]: Point): Point {
  const k = looseness([x, y]);
  const out = Math.abs(x);
  // The arm hangs down, so the end of the sleeve is as far along it at the armpit as at the outside.
  const alongArm = SLEEVE.across * out - SLEEVE.down * y;
  // Only beside the body, and not at its hem. What is behind the shirt in a picture changes without a step.
  const isSleeve = smooth(168, 188, out) * (1 - smooth(110, 270, alongArm));
  const more = SLEEVE.extra * smooth(0, 100, alongArm) * isSleeve;
  return [
    x * (1 + (WIDER - 1) * k) + Math.sign(x) * SLEEVE.across * more,
    y + (y - NECK.y) * (LONGER - 1) * k - SLEEVE.down * more,
  ];
}

/** The other way around. */
export function tighten(at: Point): Point {
  let [x, y] = at;
  // Small steps, because the start of the sleeves is stretched a lot.
  for (let i = 0; i < 80; i++) {
    const [ax, ay] = loosen([x, y]);
    x += (at[0] - ax) * 0.25;
    y += (at[1] - ay) * 0.25;
  }
  return [x, y];
}
