import { colorsOf, flatPixels, hexOf, type JoinedColor, lightOf } from './separate';
import type { Pixels } from './trace';

/** Smaller parts of a picture than this are no color of their own. */
const LEAST_SHARE = 0.0001;
/** Up to this far, in steps of 255, a pixel is a shade of one color. Further away it is a blend of two. */
const SHADE = 24;
/** And at most this part of the way to another color. Two similar colors are often the ends of a gradient. */
const SHADE_PART = 0.12;

/** The main colors of a picture as #rrggbb, light ones first. */
export function paletteOf(pixels: Pixels): string[] {
  const least = Math.max(4, pixels.width * pixels.height * LEAST_SHARE);
  return colorsOf(pixels.data, flatPixels(pixels), least)
    .sort((a, b) => lightOf(b) - lightOf(a))
    .map(({ rgb }) => hexOf(rgb));
}

const rgbOf = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/**
 * The same picture with colors of its palette changed into others. Shades stay shades, and a soft edge between two
 * colors becomes one between the new ones, so no line of the old color is left around a shape.
 */
export function recolor(
  { data, width, height }: Pixels,
  palette: string[],
  changes: JoinedColor[],
): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const colors = palette.map(rgbOf);
  const shifts = palette.map((color, i) => {
    const into = changes.find((change) => change.color === color)?.into;
    return into ? rgbOf(into).map((n, k) => n - colors[i]![k]!) : [0, 0, 0];
  });
  const none = [0, 0, 0];
  /** Every pair of colors, with the way from one to the other. */
  const pairs = colors.flatMap((a, i) =>
    colors.slice(i + 1).map((b, j) => {
      const way = b.map((n, k) => n - a[k]!);
      return {
        a,
        way,
        length: way.reduce((sum, n) => sum + n * n, 0),
        from: shifts[i]!,
        to: shifts[i + 1 + j]!,
      };
    }),
  );
  const shades = colors.map((a) => {
    const others = colors.filter((b) => b !== a).map((b) => Math.hypot(...b.map((n, k) => n - a[k]!)));
    return Math.min(SHADE, SHADE_PART * Math.min(...others)) ** 2;
  });
  const shiftOf = (r: number, g: number, b: number) => {
    let [least, best, shade] = [Number.POSITIVE_INFINITY, none, 0];
    colors.forEach((a, i) => {
      const away = (r - a[0]!) ** 2 + (g - a[1]!) ** 2 + (b - a[2]!) ** 2;
      if (away < least) [least, best, shade] = [away, shifts[i]!, shades[i]!];
    });
    if (least <= shade) return best;
    for (const { a, way, length, from, to } of pairs) {
      const [dr, dg, db] = [r - a[0]!, g - a[1]!, b - a[2]!];
      const t = Math.max(0, Math.min(1, (dr * way[0]! + dg * way[1]! + db * way[2]!) / (length || 1)));
      const away = (dr - t * way[0]!) ** 2 + (dg - t * way[1]!) ** 2 + (db - t * way[2]!) ** 2;
      if (away >= least) continue;
      // Begins where the shades of one color end, so no line shows in a gradient.
      const end = Math.min(SHADE_PART, SHADE / Math.sqrt(length || 1));
      const part = Math.max(0, Math.min(1, (t - end) / (1 - 2 * end)));
      [least, best] = [away, from.map((n, k) => n + (to[k]! - n) * part)];
    }
    return best;
  };

  const out = new Uint8ClampedArray(data);
  // Colors that differ by a step of 255 or less move together, so a photo takes no longer than a drawing.
  const known: (number[] | undefined)[] = new Array(1 << 21);
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    const key = ((out[i]! >> 1) << 14) | ((out[i + 1]! >> 1) << 7) | (out[i + 2]! >> 1);
    let shift = known[key];
    if (!shift) {
      shift = shiftOf(out[i]!, out[i + 1]!, out[i + 2]!);
      known[key] = shift;
    }
    out[i] = out[i]! + shift[0]!;
    out[i + 1] = out[i + 1]! + shift[1]!;
    out[i + 2] = out[i + 2]! + shift[2]!;
  }
  return { data: out, width, height };
}
