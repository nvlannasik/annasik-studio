import { fitFont, type Letter } from '@jinka/core';
import type { FontMatch } from './matching';

/** Not a plain import: that is waited for, and what is sent to a worker in the meantime is lost. */
const engine = import('@jinka/text');

/** The letters in the photo and what they say. */
export interface Wanted {
  letters: Letter[];
  words: string;
}
let wanted: Wanted | undefined;

/** What the settings of a text can be. */
const LIMITS = { stretch: [0.1, 10], letterSpacing: [-0.5, 2] } as const;
const isWithin = (n: number, [least, most]: readonly [number, number]) => n >= least && n <= most;

async function match(
  data: Uint8Array,
  { letters, words }: Wanted,
): Promise<Omit<FontMatch, 'fontId'> | null> {
  const { EM_MM, glyphsOf, loadFont } = await engine;
  const found = glyphsOf(loadFont(data), words);
  const fit = found && fitFont(letters, found.glyphs, found.columns);
  if (!fit || !(fit.scale > 0) || !isWithin(fit.stretch, LIMITS.stretch)) return null;
  const { spacing, ...rest } = fit;
  const letterSpacing = spacing / EM_MM;
  return isWithin(letterSpacing, LIMITS.letterSpacing) ? { ...rest, letterSpacing } : null;
}

/** First what is wanted, then one font at a time. Answers null for a font that is broken or misses a letter. */
addEventListener('message', async ({ data }: MessageEvent<Wanted | Uint8Array>) => {
  if (!(data instanceof Uint8Array)) {
    wanted = data;
    return;
  }
  let answer = null;
  try {
    answer = await match(data, wanted!);
  } catch {
    // One of hundreds. The others are still tried.
  }
  postMessage(answer);
});
