import {
  evenLight,
  flatten,
  isOnPaper,
  layerPaths,
  type PhotoFrame,
  type Pixels,
  separate,
  shapesOf,
  softened,
} from '@jinka/core';

/** The photo from the front, and what its colors are taken from. `isEven` is null where nobody has chosen. */
function makeFlat(photo: Pixels, frame: PhotoFrame, width: number, height: number, isEven: boolean | null) {
  const flat = flatten(photo, frame, width, height);
  const isPaper = isOnPaper(flat);
  return { flat, isPaper, ready: softened((isEven ?? isPaper) ? evenLight(flat) : flat) };
}

const tasks = { separate, layerPaths, makeFlat, shapesOf };
export type Tasks = typeof tasks;

/** Takes a second or two for a large design, so not where the screen is drawn. */
addEventListener('message', ({ data: [id, name, args] }: MessageEvent<[number, keyof Tasks, unknown[]]>) => {
  try {
    postMessage([id, (tasks[name] as (...args: unknown[]) => unknown)(...args)]);
  } catch (e) {
    postMessage([id, null, String(e)]);
  }
});
