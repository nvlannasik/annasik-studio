import type { FontFit } from '@jinka/core';
import type { FontChoice } from './fonts';
import type { Wanted } from './fonts.worker';
import { t } from './i18n';

/** A font for a line of letters, with what makes it as large and as wide as they are. Lengths in mm on the drawing. */
export interface FontMatch extends Omit<FontFit, 'spacing'> {
  fontId: string;
  /** As a share of the letter size, like in a text. */
  letterSpacing: number;
}

/** Those with Chinese or emoji are tens of megabytes each, and a computer has dozens of them. */
const MOST_BYTES = 5e6;
const BEST = 5;
/** Less than this is a guess: nobody would call it similar, and it can lie anywhere. */
const LEAST = 0.3;

/** Those that look most like the letters, the best first. Tries one after the other, for some seconds. */
export async function findFonts(
  wanted: Wanted,
  fonts: FontChoice[],
  signal: AbortSignal,
  onProgress: (done: number) => void,
): Promise<FontMatch[]> {
  // One of its own, because only closing it gives the memory of all those fonts back.
  const worker = new Worker(new URL('./fonts.worker.ts', import.meta.url), { type: 'module' });
  const ask = (data: Uint8Array) =>
    new Promise<Omit<FontMatch, 'fontId'> | null>((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = () =>
        reject(new Error(t('Font tidak bisa dicocokkan. Muat ulang halaman, lalu coba lagi.')));
      worker.postMessage(data);
    });
  try {
    worker.postMessage(wanted);
    const found: FontMatch[] = [];
    for (const [i, font] of fonts.entries()) {
      onProgress(i);
      const data = await font.load(MOST_BYTES).catch(() => null);
      const match = data && (await ask(data));
      signal.throwIfAborted();
      if (match && match.score > LEAST) found.push({ ...match, fontId: font.id });
    }
    return found.sort((a, b) => b.score - a.score).slice(0, BEST);
  } finally {
    worker.terminate();
  }
}
