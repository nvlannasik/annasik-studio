import type { Point } from '@jinka/core';
import { type RefObject, useEffect, useState } from 'react';

/** How large something is on the screen, in pixels. 0 by 0 until that is known. */
export function useSize(ref: RefObject<Element | null>): Point {
  const [size, setSize] = useState<Point>([0, 0]);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize([width, height]);
    });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, [ref]);
  return size;
}
