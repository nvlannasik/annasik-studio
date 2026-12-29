import { t } from './i18n';

const FRAMES_PER_SECOND = 30;
const BITS_PER_SECOND = 10_000_000;
/** What phones and Instagram can open comes first. */
const CODECS = ['avc', 'hevc', 'vp9'] as const;

/**
 * Makes an MP4 of what is drawn on the canvas. `draw` gets how far it is, from 0 to 1. Every frame is waited for, so a
 * slow computer takes longer and loses nothing. Stops without a film when the signal says so.
 */
export async function film(
  canvas: HTMLCanvasElement,
  draw: (part: number) => void,
  seconds: number,
  signal: AbortSignal,
): Promise<Blob> {
  const { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, Quality } =
    await import('mediabunny');
  const quality = new Quality({ bitrate: BITS_PER_SECOND });
  // Before the encoder is asked, because it depends on the size.
  draw(0);
  const { width, height } = canvas;
  const codec = await getFirstEncodableVideoCodec([...CODECS], { width, height, quality });
  if (!codec) throw new Error(t('Browser ini tidak bisa membuat video. Pakai Chrome atau Edge.'));
  const target = new BufferTarget();
  // What describes the film comes first in the file, so it plays while it is still loading.
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new CanvasSource(canvas, { codec, quality });
  output.addVideoTrack(source, { frameRate: FRAMES_PER_SECOND });
  try {
    await output.start();
    const frames = seconds * FRAMES_PER_SECOND;
    for (let frame = 0; frame < frames; frame++) {
      signal.throwIfAborted();
      draw(frame / frames);
      await source.add(frame / FRAMES_PER_SECOND, 1 / FRAMES_PER_SECOND);
      // Lets the page show it, and hear a click on Cancel. Not a timer: those are slow in a tab that nobody sees.
      await new Promise<void>((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => resolve();
        port2.postMessage(null);
      });
    }
    signal.throwIfAborted();
    await output.finalize();
  } catch (e) {
    await output.cancel();
    throw e;
  }
  return new Blob([target.buffer!], { type: 'video/mp4' });
}
