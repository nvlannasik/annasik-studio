import { layerPaths, separate } from '@jinka/core';

const tasks = { separate, layerPaths };
export type Tasks = typeof tasks;

/** Takes a second or two for a large design, so not where the screen is drawn. */
addEventListener('message', ({ data: [id, name, args] }: MessageEvent<[number, keyof Tasks, unknown[]]>) => {
  try {
    postMessage([id, (tasks[name] as (...args: unknown[]) => unknown)(...args)]);
  } catch (e) {
    postMessage([id, null, String(e)]);
  }
});
