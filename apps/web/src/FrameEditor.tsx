import { isUsable, type PhotoFrame, type Point, pointIn } from '@jinka/core';
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import { type Text, t } from './i18n';

interface FrameEditorProps {
  /** The photo, and its size in pixels. */
  url: string;
  width: number;
  height: number;
  frame: PhotoFrame;
  onChange: (frame: PhotoFrame, key: string) => void;
}

const CORNERS: Text[] = ['Pojok kiri atas', 'Pojok kanan atas', 'Pojok kanan bawah', 'Pojok kiri bawah'];
const SIDES: Text[] = [
  'Lengkungan sisi atas',
  'Lengkungan sisi kanan',
  'Lengkungan sisi bawah',
  'Lengkungan sisi kiri',
];
/** The middle of each side, in the order of `bends`. */
const MIDDLES: Point[] = [
  [0.5, 0],
  [1, 0.5],
  [0.5, 1],
  [0, 0.5],
];
/** Lines across the frame that show how it will be made flat. The outer ones are its sides. */
const LINES = [0, 0.25, 0.5, 0.75, 1];
const STEPS = 24;
/** Room for the handles around the photo, and their size, in pixels of the screen. */
const ROOM = 26;
const [CORNER_SIZE, BEND_SIZE, TOUCH] = [8, 7, 20];

/** Also while the corners cross, where nothing could be made flat. */
function placeIn(frame: PhotoFrame, [u, v]: Point): Point {
  if (isUsable(frame)) return pointIn(frame, [u, v]);
  const [a, b, c, d] = frame.corners;
  const mix = (i: 0 | 1) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v;
  return [mix(0), mix(1)];
}

/** Puts a frame around something flat in a photo. */
export function FrameEditor({ url, width, height, frame, onChange }: FrameEditorProps) {
  const svg = useRef<SVGSVGElement>(null);
  const [room, setRoom] = useState<Point>([0, 0]);
  const grabbed = useRef<{ i: number; isBend: boolean; offset: Point } | null>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setRoom([width, height]);
    });
    watch.observe(svg.current!);
    return () => watch.disconnect();
  }, []);

  /** Pixels of the screen for one of the photo. */
  const k = Math.max(0.001, Math.min((room[0] - 2 * ROOM) / width, (room[1] - 2 * ROOM) / height));
  const [left, top] = [(room[0] - width * k) / 2, (room[1] - height * k) / 2];
  const toScreen = ([x, y]: Point): Point => [left + x * k, top + y * k];
  const at = (u: number, v: number) => toScreen(placeIn(frame, [u, v])).join(' ');
  const line = (place: (t: number) => Point) =>
    `M${Array.from({ length: STEPS + 1 }, (_, i) => at(...place(i / STEPS))).join('L')}`;

  const handleAt = (i: number, isBend: boolean) => (isBend ? placeIn(frame, MIDDLES[i]!) : frame.corners[i]!);
  function move(i: number, isBend: boolean, [x, y]: Point) {
    if (isBend) {
      // Only away from the straight line between the corners.
      const [fx, fy] = placeIn({ ...frame, bends: [0, 0, 0, 0] }, MIDDLES[i]!);
      const [from, to] = [frame.corners[i]!, frame.corners[(i + 1) % 4]!];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const away = ((x - fx) * (to[1] - from[1]) - (y - fy) * (to[0] - from[0])) / length;
      const most = Math.max(width, height) / 2;
      const bends = frame.bends.map((bend, k) => (k === i ? Math.max(-most, Math.min(most, away)) : bend));
      return onChange({ ...frame, bends: bends as PhotoFrame['bends'] }, `bend ${i}`);
    }
    const inside: Point = [Math.max(0, Math.min(width, x)), Math.max(0, Math.min(height, y))];
    const corners = frame.corners.map((corner, k) => (k === i ? inside : corner));
    onChange({ ...frame, corners: corners as PhotoFrame['corners'] }, `corner ${i}`);
  }
  const pointerAt = (e: PointerEvent): Point => {
    const box = svg.current!.getBoundingClientRect();
    return [(e.clientX - box.left - left) / k, (e.clientY - box.top - top) / k];
  };
  const handle = (i: number, isBend: boolean) => {
    const [x, y] = toScreen(handleAt(i, isBend));
    const name = t((isBend ? SIDES : CORNERS)[i]!);
    return (
      // biome-ignore lint/a11y/useSemanticElements: a button cannot be inside an SVG.
      <g
        key={name}
        className="handle"
        role="button"
        tabIndex={0}
        aria-label={name}
        transform={`translate(${x} ${y})`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const [px, py] = pointerAt(e);
          const [hx, hy] = handleAt(i, isBend);
          grabbed.current = { i, isBend, offset: [hx - px, hy - py] };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const held = grabbed.current;
          if (!held) return;
          const [px, py] = pointerAt(e);
          move(held.i, held.isBend, [px + held.offset[0], py + held.offset[1]]);
        }}
        onPointerUp={() => {
          grabbed.current = null;
        }}
        onPointerCancel={() => {
          grabbed.current = null;
        }}
        onKeyDown={(e: KeyboardEvent) => {
          const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (!way || e.metaKey || e.ctrlKey || e.altKey) return;
          e.preventDefault();
          const by = e.shiftKey ? 10 : 1;
          const [hx, hy] = handleAt(i, isBend);
          move(i, isBend, [hx + way[0]! * by, hy + way[1]! * by]);
        }}
      >
        <circle className="touch" r={TOUCH} />
        {isBend ? (
          <circle r={BEND_SIZE} />
        ) : (
          <rect x={-CORNER_SIZE} y={-CORNER_SIZE} width={2 * CORNER_SIZE} height={2 * CORNER_SIZE} rx={2} />
        )}
      </g>
    );
  };
  return (
    <svg ref={svg} className="frame" aria-label={t('Foto asli')}>
      {/* Not before its place is known, or the corners would jump away from the pointer. */}
      {room[0] > 0 && (
        <>
          <image href={url} x={left} y={top} width={width * k} height={height * k} />
          {LINES.map((t) => (
            <g key={t} className={t % 1 ? 'guide' : 'side'}>
              <path d={line((s) => [s, t])} />
              <path d={line((s) => [t, s])} />
            </g>
          ))}
          {[true, false].map((isBend) => [0, 1, 2, 3].map((i) => handle(i, isBend)))}
        </>
      )}
    </svg>
  );
}
