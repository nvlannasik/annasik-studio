import { type Path, type Point, weld } from '@jinka/core';
import { encode } from 'uqr';

/** Always light around the code, or a camera does not find it. */
const QUIET_SQUARES = 4;
/** Smaller squares run together in print, or are too small for a camera. */
export const SMALLEST_SQUARE_MM = 0.4;
/** What a code is drawn at. The object gives it its real size. */
export const QR_BOX = 50;

export interface QrCode {
  letters: Path[];
  /** From side to side, with the light ones around it. */
  squares: number;
}

const rectangle = (x: number, y: number, w: number, h: number): Path => {
  const pts: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  return { closed: true, pts };
};
export const qrFrame = (): Path[] => [rectangle(0, 0, QR_BOX, QR_BOX)];

const made = new Map<string, QrCode | null>();
/** null when there is nothing to say, or too much. */
export function qrOf(words: string): QrCode | null {
  const known = made.get(words);
  if (known !== undefined) return known;
  // Enough for all cards of a table, and it does not grow while someone types.
  if (made.size > 1000) made.clear();
  const code = drawn(words);
  made.set(words, code);
  return code;
}

function drawn(words: string): QrCode | null {
  if (!words.trim()) return null;
  let rows: boolean[][];
  try {
    rows = encode(words, { ecc: 'M', boostEcc: true, border: 0 }).data;
  } catch {
    return null;
  }
  const squares = rows.length + 2 * QUIET_SQUARES;
  const mm = QR_BOX / squares;
  const dark = rows.flatMap((row, y) => {
    const runs: Path[] = [];
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      const from = x;
      while (row[x + 1]) x++;
      runs.push(rectangle((from + QUIET_SQUARES) * mm, (y + QUIET_SQUARES) * mm, (x + 1 - from) * mm, mm));
    }
    return runs;
  });
  // As one shape, or a thin white line could show between two rows.
  return { letters: weld(dark), squares };
}
