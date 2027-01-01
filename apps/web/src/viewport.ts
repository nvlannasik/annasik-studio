import type { Point } from '@jinka/core';

/** The part of the material that is shown. */
export interface Viewport {
  /** Pixels per mm. */
  s: number;
  /** What lies at the rulers, in mm from the machine origin: across, and along the feed. */
  start: number;
  from: number;
}

const MAX_SCALE = 60;

/** `at` is the pointer, in pixels from the rulers. What is under it stays there. */
export function zoomAt({ s, start, from }: Viewport, at: Point, factor: number, most = MAX_SCALE): Viewport {
  const next = Math.min(most, s * factor);
  const by = 1 / s - 1 / next;
  return { s: next, start: start + at[0] * by, from: from + at[1] * by };
}

/**
 * How much larger a wheel makes the picture. null where it moves the picture instead: zooming takes Cmd, Ctrl or a
 * pinch, which arrives as a wheel with ctrlKey in small steps. A real wheel has large ones.
 */
export function wheelZoom(e: Pick<WheelEvent, 'deltaY' | 'ctrlKey' | 'metaKey'>): number | null {
  if (e.ctrlKey) return Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) * 0.01);
  return e.metaKey ? Math.exp(-e.deltaY * 0.0015) : null;
}

/**
 * Shows no empty space beyond 0 and `end`, in mm. `size` is the room for the picture, in pixels. What is smaller than
 * that room lies at 0, or with `isCentered` in the middle.
 */
export function keepInside(v: Viewport, size: Point, end: Point, isCentered = false): Viewport {
  const keep = (mm: number, i: 0 | 1) => {
    const left = end[i] - size[i] / v.s;
    return isCentered && left < 0 ? left / 2 : Math.max(0, Math.min(mm, left));
  };
  return { ...v, start: keep(v.start, 0), from: keep(v.from, 1) };
}
