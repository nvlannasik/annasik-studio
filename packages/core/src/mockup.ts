import type { Box, Point } from './geometry';
import type { Pixels } from './trace';

/** Cloth as it is in a photo. Where the photo is transparent there is none. */
export interface Cloth {
  pixels: Pixels;
  /** How light each pixel is, from 0 to 1. */
  light: Float32Array;
  /** How far the folds shift a print at each pixel, in pixels. */
  across: Float32Array;
  down: Float32Array;
}

/** Both are for a photo that is 1 wide. Wide enough that a print follows the folds and not the threads. */
const BLUR = 0.0045;
const BEND = 5e-5;
const MOST_BEND = 0.01;
/** Vinyl reflects the light more evenly than cotton. */
const VINYL_CONTRAST = 0.75;
/** White vinyl is not as white as the screen, so the threads stay visible in it. */
const VINYL_WHITE = 0.95;

export function clothOf(pixels: Pixels): Cloth {
  const { data, width, height } = pixels;
  const light = new Float32Array(width * height);
  const cover = new Float32Array(width * height);
  const soft = new Float32Array(width * height);
  for (let i = 0; i < light.length; i++) {
    light[i] = (0.3 * data[i * 4]! + 0.59 * data[i * 4 + 1]! + 0.11 * data[i * 4 + 2]!) / 255;
    cover[i] = data[i * 4 + 3]! / 255;
    soft[i] = light[i]! * cover[i]!;
  }
  // What is beside the cloth must not count, or its edge would look like a fold.
  const radius = Math.max(1, Math.round(width * BLUR));
  blur(soft, width, height, radius);
  blur(cover, width, height, radius);
  for (let i = 0; i < soft.length; i++) soft[i] = Math.log(Math.max(0.02, soft[i]! / (cover[i]! || 1)));

  const across = new Float32Array(width * height);
  const down = new Float32Array(width * height);
  const most = width * MOST_BEND;
  const bend = (slope: number) => Math.max(-most, Math.min(most, slope * BEND * width * width));
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (cover[i]! < 0.99) continue;
      across[i] = bend((soft[i + 1]! - soft[i - 1]!) / 2);
      down[i] = bend((soft[i + width]! - soft[i - width]!) / 2);
    }
  return { pixels, light, across, down };
}

/** Three times the mean of the neighbours, along both sides. Close to a Gaussian blur. */
function blur(values: Float32Array, width: number, height: number, radius: number) {
  const line = new Float32Array(Math.max(width, height));
  const along = (start: number, step: number, count: number) => {
    const at = (i: number) => line[Math.max(0, Math.min(count - 1, i))]!;
    for (let i = 0; i < count; i++) line[i] = values[start + i * step]!;
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += at(i);
    for (let i = 0; i < count; i++) {
      values[start + i * step] = sum / (2 * radius + 1);
      sum += at(i + radius + 1) - at(i - radius);
    }
  };
  for (let n = 0; n < 3; n++) {
    for (let y = 0; y < height; y++) along(y * width, 1, width);
    for (let x = 0; x < width; x++) along(x, width, height);
  }
}

/** The lightness of most of the cloth in this part of the photo. What is darker lies in a fold. */
export function lightIn({ pixels: { data, width, height }, light }: Cloth, { x, y, w, h }: Box): number {
  const counts = new Uint32Array(256);
  let total = 0;
  const [right, bottom] = [Math.min(width, x + w), Math.min(height, y + h)];
  for (let py = Math.max(0, Math.round(y)); py < bottom; py++)
    for (let px = Math.max(0, Math.round(x)); px < right; px++) {
      const i = py * width + px;
      if (data[i * 4 + 3]! < 255) continue;
      counts[Math.round(light[i]! * 255)]!++;
      total++;
    }
  let level = 0;
  for (let seen = 0; level < 255; level++) {
    seen += counts[level]!;
    if (seen >= total / 2) break;
  }
  return Math.max(1, level) / 255;
}

/** The cloth in another color, as #rrggbb would have it, with the same folds. `normal` is from `lightIn`. */
export function dye(
  { pixels: { data, width, height }, light }: Cloth,
  normal: number,
  color: readonly [number, number, number],
): Pixels {
  // Folds show more in dark cloth. In white cloth they would look dirty.
  const contrast = 1.5 - (0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2]) / 255;
  const dyed = new Uint8ClampedArray(data.length);
  for (let i = 0; i < light.length; i++) {
    const shade = 1 + (light[i]! / normal - 1) * contrast;
    for (let c = 0; c < 3; c++) dyed[i * 4 + c] = color[c]! * shade;
    dyed[i * 4 + 3] = data[i * 4 + 3]!;
  }
  return { data: dyed, width, height };
}

/**
 * A print on the cloth, to be drawn over it. `art` has the size it has in the photo, with its corner at `at`. The
 * result is a little larger, because folds push it outwards. `isClear` is for film that the cloth shows through: it has
 * to be multiplied with the cloth, which has the folds already.
 */
export function printOn(
  cloth: Cloth,
  normal: number,
  art: Pixels,
  at: Point,
  isClear = false,
): { pixels: Pixels; at: Point } {
  const { pixels: photo, light, across, down } = cloth;
  const edge = Math.ceil(photo.width * MOST_BEND) + 1;
  const [left, top] = [Math.round(at[0]) - edge, Math.round(at[1]) - edge];
  const width = art.width + 2 * edge;
  const height = art.height + 2 * edge;
  const data = new Uint8ClampedArray(width * height * 4);
  const sum = [0, 0, 0, 0];
  for (let y = Math.max(0, -top); y < Math.min(height, photo.height - top); y++)
    for (let x = Math.max(0, -left); x < Math.min(width, photo.width - left); x++) {
      const i = (top + y) * photo.width + left + x;
      const cover = photo.data[i * 4 + 3]! / 255;
      if (!cover) continue;
      const fromX = x - edge + across[i]!;
      const fromY = y - edge + down[i]!;
      const [x0, y0] = [Math.floor(fromX), Math.floor(fromY)];
      sum.fill(0);
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const [px, py] = [x0 + dx, y0 + dy];
          if (px < 0 || py < 0 || px >= art.width || py >= art.height) continue;
          const j = (py * art.width + px) * 4;
          const share = Math.abs(1 - dx - fromX + x0) * Math.abs(1 - dy - fromY + y0) * art.data[j + 3]!;
          for (let c = 0; c < 3; c++) sum[c]! += art.data[j + c]! * share;
          sum[3]! += share;
        }
      const alpha = sum[3]!;
      if (!alpha) continue;
      const shade = isClear ? 1 : VINYL_WHITE * Math.min(1.25, 1 + (light[i]! / normal - 1) * VINYL_CONTRAST);
      const to = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) data[to + c] = (sum[c]! / alpha) * shade;
      data[to + 3] = alpha * cover;
    }
  return { pixels: { data, width, height }, at: [left, top] };
}

/** The part of a picture that is not transparent. null when all of it is. */
export function visibleBox({ data, width, height }: Pixels): Box | null {
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! < 128) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}
