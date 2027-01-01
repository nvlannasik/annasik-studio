import {
  addNode,
  bounds,
  type ColorShape,
  type Curve,
  type CurveNode,
  dist,
  moveHandle,
  moveNodes,
  nearestOn,
  type Point,
  removeNodes,
  setSmooth,
  soften,
  stackOf,
  straighten,
  toPathData,
} from '@jinka/core';
import { Maximize, MousePointer2, PenTool, Spline, ZoomIn, ZoomOut } from 'lucide-react';
import { memo, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { colorName } from './colors';
import {
  changeCurves,
  existing,
  keyOf,
  moveShapes,
  type NodeKey,
  nodesOf,
  paintShapes,
  placesIn,
  withHoles,
} from './edits';
import { RangeField } from './fields';
import { IconButton, shortcut } from './IconButton';
import { Info } from './Info';
import { type Text, t } from './i18n';
import type { Edited, TracedText } from './traced';
import { useSize } from './useSize';
import { keepInside, type Viewport, zoomAt } from './viewport';
import { FindFont, type FontShelf, Lettering, WordsPanel } from './WordsPanel';

interface ShapeEditorProps extends FontShelf {
  edited: Edited;
  /** In mm. */
  width: number;
  height: number;
  /** The flat photo, to compare with. */
  photoUrl: string;
  /** Changes with the same key right after each other are one step. */
  onChange: (edited: Edited, key?: string) => void;
}

type Tool = 'pick' | 'node' | 'draw';
const TOOLS = [
  ['pick', 'Pilih', MousePointer2, 'V'],
  ['node', 'Titik', Spline, 'A'],
  ['draw', 'Pena', PenTool, 'P'],
] as const satisfies readonly (readonly [Tool, Text, typeof PenTool, string])[];

/** What the pointer holds, with everything as it was when it was grabbed, so rounding does not add up. */
type Held = { start: Point; key: string } & (
  | { what: 'shapes'; from: ColorShape[]; picked: number[] }
  | { what: 'nodes'; from: ColorShape[]; picked: NodeKey[] }
  | { what: 'handle'; from: ColorShape[]; node: NodeKey; which: 'before' | 'after' }
  | { what: 'text'; from: TracedText[]; picked: number }
  | { what: 'box'; shape: number | null; isMore: boolean }
  | { what: 'view'; from: Viewport }
  | { what: 'draft' }
);

/** Room around the drawing, as a share of its longest side, so that nodes at its edge can be grabbed. */
const ROOM = 0.06;
/** In pixels: a smaller movement is a click. */
const CLICK = 4;
const NEAR = 10;
/** Handles of more nodes than this would only be in the way. */
const MOST_HANDLES = 12;
const NUDGE_MM = 0.1;
/** The pixels that softening counts in, along the longest side. As many as the photo has at most. */
const PIXELS = 2000;
const NEW_COLOR = '#000000';
const NONE = { roots: [], all: [] };
/** How many nodes each curve has. */
const countsOf = (shapes: ColorShape[]) => shapes.map(({ curves }) => curves.map((c) => c.length)).join(' ');

const ShapePath = memo(function ShapePath({ shape, name }: { shape: ColorShape; name: number }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a button cannot be inside an SVG.
    <path
      className="shape"
      data-shape={name}
      role="button"
      tabIndex={0}
      aria-label={t('Bentuk {n} ({color})', { n: name + 1, color: t(colorName(shape.color)) })}
      fill={shape.color}
      fillRule="evenodd"
      d={toPathData(shape.curves)}
    />
  );
});

/** A light line under a dark one, to be seen on any color. */
const Outline = ({ d }: { d: string }) => (
  <>
    <path className="picked under" d={d} />
    <path className="picked" d={d} />
  </>
);

/** Lets one change shapes node by node, over the photo. Fills the board and the settings of a room. */
export function ShapeEditor({
  edited,
  width,
  height,
  photoUrl,
  fonts,
  addFonts,
  onChange,
}: ShapeEditorProps) {
  const { shapes, texts } = edited;
  const svg = useRef<SVGSVGElement>(null);
  const room = useSize(svg);
  const [tool, setTool] = useState<Tool>('pick');
  /** `roots` are those that were clicked, `all` has what belongs to them too. */
  const [chosen, setChosen] = useState<{ roots: number[]; all: number[] }>(NONE);
  const [pickedNodes, setNodes] = useState<NodeKey[]>([]);
  /** A text is picked by itself. */
  const [pickedText, setText] = useState<number | null>(null);
  const [draft, setDraft] = useState<CurveNode[]>([]);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [marquee, setMarquee] = useState<[Point, Point] | null>(null);
  const [newColor, setNewColor] = useState<string | null>(null);
  const [veil, setVeil] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  /** Where making smooth did nothing, so that one is told. */
  const [rigid, setRigid] = useState<string | null>(null);
  /** null shows everything. */
  const [seen, setSeen] = useState<Viewport | null>(null);
  const held = useRef<Held | null>(null);
  /** Tells one drag from the next. */
  const drags = useRef(0);
  /** The nodes of the last two presses. The browser only tells that there was a double click, not on what. */
  const presses = useRef<(NodeKey | undefined)[]>([]);

  // ---- Shapes and nodes are known by their numbers, which are others after an undo. ----
  const own = useRef(edited);
  const putAll = (next: Edited, key?: string) => {
    own.current = next;
    onChange(next, key);
  };
  const put = (next: ColorShape[], key?: string) => putAll({ shapes: next, texts }, key);
  const [last, setLast] = useState(edited);
  if (edited !== last) {
    setLast(edited);
    if (edited !== own.current) {
      if (shapes.length !== last.shapes.length) setChosen(NONE);
      if (countsOf(shapes) !== countsOf(last.shapes)) setNodes([]);
      if (texts.length !== last.texts.length) setText(null);
    }
  }
  const picked = chosen.all.filter((s) => shapes[s]);
  const roots = chosen.roots.filter((s) => shapes[s]);
  const nodes = existing(shapes, pickedNodes);
  const text = pickedText === null ? undefined : texts[pickedText];
  const longest = Math.max(width, height);
  const colors = useMemo(
    () => [...new Set([...shapes, ...texts].map(({ color }) => color))].slice(0, 8),
    [shapes, texts],
  );

  // ---- From mm to pixels and back. ----
  const pad = ROOM * longest;
  const end: Point = [width + 2 * pad, height + 2 * pad];
  const whole = Math.max(1e-6, Math.min(room[0] / end[0], room[1] / end[1]));
  const view = keepInside(seen ?? { s: whole, start: 0, from: 0 }, room, end, true);
  const toScreen = ([x, y]: Point): Point => [
    (x + pad - view.start) * view.s,
    (y + pad - view.from) * view.s,
  ];
  const toMm = ([x, y]: Point): Point => [x / view.s + view.start - pad, y / view.s + view.from - pad];
  const [left, top] = toScreen([0, 0]);
  const onDrawing = `translate(${left} ${top}) scale(${view.s})`;
  const zoom = (factor: number, at: Point = [room[0] / 2, room[1] / 2]) => {
    const next = zoomAt(view, at, factor, Math.max(60, 40 * whole));
    setSeen(next.s > whole * 1.001 ? next : null);
  };
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  /** In pixels. Where everything is in view there is nowhere to go. */
  const pan = ([dx, dy]: Point) =>
    setSeen(
      (v) => v && keepInside({ ...v, start: v.start + dx / v.s, from: v.from + dy / v.s }, room, end, true),
    );
  const panNow = useRef(pan);
  panNow.current = pan;
  // Not onWheel: React listens passively.
  useEffect(() => {
    const board = svg.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // What is held would jump.
      if (held.current) return;
      if (!e.ctrlKey && !e.metaKey) return panNow.current([e.deltaX, e.deltaY]);
      const box = board.getBoundingClientRect();
      // Pinching on a trackpad arrives as a wheel with ctrlKey, in small steps. A real wheel has large ones.
      const by = e.ctrlKey ? Math.max(-25, Math.min(25, e.deltaY)) * 0.01 : e.deltaY * 0.0015;
      zoomNow.current(Math.exp(-by), [e.clientX - box.left, e.clientY - box.top]);
    };
    board.addEventListener('wheel', onWheel, { passive: false });
    return () => board.removeEventListener('wheel', onWheel);
  }, []);

  // ---- What the buttons and keys do. ----
  const pickShapes = (next: number[]) => {
    setChosen(withHoles(shapes, next));
    setNodes([]);
    setText(null);
  };
  const pickText = (next: number) => {
    setChosen(NONE);
    setText(next);
  };
  const choose = (next: Tool) => {
    setTool(next);
    setNodes([]);
    setDraft([]);
    setText(null);
  };
  const changeText = (i: number, to: Partial<TracedText>, key: string, from = texts) =>
    putAll({ shapes, texts: from.with(i, { ...from[i]!, ...to }) }, `${key} text ${i}`);
  const moveText = (i: number, [dx, dy]: Point, key: string, from = texts) => {
    const [x, y] = from[i]!.moved;
    changeText(i, { moved: [x + dx, y + dy] }, key, from);
  };
  function replace(words: string, matches: TracedText['matches']) {
    const { color } = shapes[roots[0]!]!;
    putAll({
      shapes: shapes.filter((_, s) => !picked.includes(s)),
      texts: [...texts, { words, color, matches, chosen: 0, moved: [0, 0] }],
    });
    pickText(texts.length);
  }
  function remove() {
    if (tool === 'node') {
      if (!nodes.length) return;
      const next = changeCurves(shapes, nodes, removeNodes);
      put(next);
      // The numbers of the shapes after one that is gone are others now.
      if (next.length !== shapes.length) setChosen(NONE);
      setNodes([]);
    } else if (text) {
      putAll({ shapes, texts: texts.filter((other) => other !== text) });
      setText(null);
    } else if (picked.length) {
      put(shapes.filter((_, s) => !picked.includes(s)));
      setChosen(NONE);
    }
  }
  /** Changes the nodes that are picked, or all of the shapes. */
  const change = (make: (curve: Curve, picked: ReadonlySet<number>) => Curve, isSame = false) => {
    put(changeCurves(shapes, tool === 'node' ? nodes : nodesOf(shapes, picked), make));
    // There are other nodes now.
    if (!isSame) setNodes([]);
  };
  const chosenNow = [tool, roots, nodes].join(' ');
  function smoothen() {
    let isSmoother = false;
    const soft = (curve: Curve, picked: ReadonlySet<number>) => {
      const next = soften(curve, picked, longest / PIXELS);
      isSmoother ||= next !== curve;
      return next;
    };
    const next = changeCurves(shapes, tool === 'node' ? nodes : nodesOf(shapes, picked), soft);
    setRigid(isSmoother ? null : chosenNow);
    if (!isSmoother) return;
    put(next);
    setNodes([]);
  }
  function nudge(by: Point) {
    if (tool === 'node' && nodes.length)
      put(
        changeCurves(shapes, nodes, (curve, picked) => moveNodes(curve, picked, by)),
        'nudge nodes',
      );
    else if (text) moveText(pickedText!, by, 'nudge');
    else if (tool === 'pick' && picked.length) put(moveShapes(shapes, picked, by), 'nudge shapes');
  }
  const canClose = draft.length > 2 || (draft.length === 2 && draft.some((node) => node.isSmooth));
  function close() {
    if (!canClose) return;
    put([...shapes, { color: newColor ?? colors[0] ?? NEW_COLOR, curves: [draft] }]);
    setDraft([]);
    setTool('node');
    setChosen({ roots: [shapes.length], all: [shapes.length] });
    setNodes([]);
  }
  /** As one clicks on it. `isMore` adds to what was picked, or takes it away. */
  function pick(part: HTMLElement | SVGElement, isMore: boolean) {
    const { node, shape, text } = part.dataset;
    if (node !== undefined)
      setNodes(!isMore ? [node] : nodes.includes(node) ? nodes.filter((n) => n !== node) : [...nodes, node]);
    else if (text !== undefined) pickText(Number(text));
    else if (shape !== undefined) {
      const s = Number(shape);
      pickShapes(!isMore ? [s] : roots.includes(s) ? roots.filter((root) => root !== s) : [...roots, s]);
    }
  }
  function onKey(e: KeyboardEvent) {
    // Typing a number is not editing a shape.
    const target = e.target instanceof Element ? e.target : document.body;
    if (target.closest('input:not([type="radio"]), .popover')) return;
    // These keys work the buttons too.
    if (target.closest('input, button') && /^( |Enter|Arrow.*)$/.test(e.key)) return;
    const take = (act: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      act();
    };
    const [isCommand, key] = [e.metaKey || e.ctrlKey, e.key.toLowerCase()];
    if (isCommand) {
      if (key === 'z' && !e.shiftKey && draft.length) take(() => setDraft(draft.slice(0, -1)));
      if (key === 'a' && tool !== 'draw')
        take(() => {
          if (tool === 'node' && picked.length) setNodes(nodesOf(shapes, picked));
          else pickShapes(shapes.map((_, s) => s));
          // The arrows are for what is picked now, not for the next tool.
          svg.current?.focus();
        });
      return;
    }
    const part = target.closest<SVGElement>('[data-node], [data-shape], [data-text]');
    if (e.key === ' ' && !part) return take(() => setIsPanning(true));
    if (part && tool !== 'draw' && (e.key === 'Enter' || e.key === ' '))
      return take(() => pick(part, e.shiftKey));
    if (e.key === 'Enter' && draft.length) return take(close);
    if (e.key === 'Escape')
      return take(() => {
        if (draft.length) setDraft([]);
        else if (nodes.length) setNodes([]);
        else pickShapes([]);
      });
    if (e.key === 'Delete' || e.key === 'Backspace')
      return take(() => (draft.length ? setDraft(draft.slice(0, -1)) : remove()));
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const by = NUDGE_MM * (e.shiftKey ? 10 : 1);
    if (way) return take(() => nudge([way[0]! * by, way[1]! * by]));
    const other = !e.altKey && TOOLS.find(([, , , letter]) => letter.toLowerCase() === key);
    if (other) take(() => choose(other[0]));
  }
  const keyNow = useRef(onKey);
  keyNow.current = onKey;
  // Before the room, which would undo more than the last point of a new shape.
  useEffect(() => {
    const down = (e: KeyboardEvent) => keyNow.current(e);
    const up = (e: KeyboardEvent) => e.key === ' ' && setIsPanning(false);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, []);

  // ---- The pointer. ----
  const pointerAt = (e: PointerEvent): Point => {
    const box = svg.current!.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    const start = pointerAt(e);
    const key = `drag ${++drags.current}`;
    const isView = e.button === 1 || (e.button === 0 && isPanning);
    if (!isView && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (isView) {
      held.current = { what: 'view', start, key, from: view };
      return;
    }
    const at = toMm(start);
    if (tool === 'draw') {
      if (canClose && dist(start, toScreen(draft[0]!.at)) < NEAR) return close();
      setDraft([...draft, { at, before: at, after: at, isSmooth: false }]);
      held.current = { what: 'draft', start, key };
      return;
    }
    const part = (e.target as Element).closest<SVGElement>(
      '[data-node], [data-handle], [data-line], [data-shape], [data-text]',
    );
    const { node, handle, line, shape, text } = part?.dataset ?? {};
    presses.current = [presses.current.at(-1), e.shiftKey ? undefined : node];
    if (handle !== undefined) {
      const which = part!.dataset.which === 'before' ? 'before' : 'after';
      held.current = { what: 'handle', start, key, from: shapes, node: handle, which };
    } else if (node !== undefined) {
      if (e.shiftKey) return pick(part!, true);
      const own = nodes.includes(node) ? nodes : [node];
      setNodes(own);
      held.current = { what: 'nodes', start, key, from: shapes, picked: own };
    } else if (line !== undefined) {
      const [s, c] = line.split('.').map(Number) as [number, number];
      const { side, t } = nearestOn(shapes[s]!.curves[c]!, at);
      const more = shapes.with(s, {
        ...shapes[s]!,
        curves: shapes[s]!.curves.with(c, addNode(shapes[s]!.curves[c]!, side, t)),
      });
      const own = [keyOf(s, c, side + 1)];
      put(more, key);
      setNodes(own);
      held.current = { what: 'nodes', start, key, from: more, picked: own };
    } else if (text !== undefined) {
      pickText(Number(text));
      held.current = { what: 'text', start, key, from: texts, picked: Number(text) };
    } else {
      const s = shape === undefined ? null : Number(shape);
      // The ground that others lie on is not dragged by accident: there one draws a box.
      const isLoose = s !== null && !e.shiftKey && (picked.includes(s) || !stackOf(shapes)[s]!.isBase);
      if (tool === 'pick' && isLoose) {
        const own = picked.includes(s) ? { roots, all: picked } : withHoles(shapes, [s]);
        setChosen(own);
        setText(null);
        held.current = { what: 'shapes', start, key, from: shapes, picked: own.all };
      } else held.current = { what: 'box', start, key, shape: s, isMore: e.shiftKey };
    }
  }
  function onPointerMove(e: PointerEvent) {
    const now = pointerAt(e);
    const h = held.current;
    if (tool === 'draw') setPointer(now);
    if (!h) return;
    const [dx, dy] = [now[0] - h.start[0], now[1] - h.start[1]];
    if (h.what === 'view') {
      setSeen(seen && { ...h.from, start: h.from.start - dx / h.from.s, from: h.from.from - dy / h.from.s });
      return;
    }
    const isClick = Math.hypot(dx, dy) < CLICK;
    if (h.what === 'box') return setMarquee(isClick ? null : [h.start, now]);
    if (h.what === 'draft') {
      const last = draft.at(-1)!;
      const [x, y] = toMm(now);
      const before: Point = [2 * last.at[0] - x, 2 * last.at[1] - y];
      const pulled = isClick
        ? { ...last, before: last.at, after: last.at, isSmooth: false }
        : { ...last, before, after: [x, y] as Point, isSmooth: true };
      return setDraft(draft.with(-1, pulled));
    }
    // With Shift only across or only along.
    const isLevel = Math.abs(dx) > Math.abs(dy);
    const by: Point =
      e.shiftKey && h.what !== 'handle'
        ? [isLevel ? dx / view.s : 0, isLevel ? 0 : dy / view.s]
        : [dx / view.s, dy / view.s];
    if (h.what === 'text') {
      if (!isClick || texts !== h.from) moveText(h.picked, by, h.key, h.from);
    } else if (h.what === 'shapes') {
      if (!isClick || shapes !== h.from) put(moveShapes(h.from, h.picked, by), h.key);
    } else if (h.what === 'nodes') {
      if (isClick && shapes === h.from) return;
      // Two drags right after each other are no double click.
      presses.current = [];
      put(
        changeCurves(h.from, h.picked, (curve, picked) => moveNodes(curve, picked, by)),
        h.key,
      );
    } else {
      const [s, c, n] = placesIn(h.node);
      const from = h.from[s]!.curves[c]![n]![h.which];
      put(
        changeCurves(h.from, [h.node], (curve) =>
          moveHandle(curve, n, h.which, [from[0] + by[0], from[1] + by[1]]),
        ),
        h.key,
      );
    }
  }
  /** From sharp to smooth and back, without going to the buttons. */
  function onDoubleClick() {
    const [first, second] = presses.current;
    if (tool !== 'node' || second === undefined || first !== second) return;
    const turn = (curve: Curve, picked: ReadonlySet<number>) =>
      setSmooth(curve, picked, !curve[placesIn(second)[2]]!.isSmooth);
    put(changeCurves(shapes, [second], turn));
  }
  function onPointerUp(e: PointerEvent) {
    const h = held.current;
    held.current = null;
    setMarquee(null);
    if (h?.what !== 'box') return;
    const now = pointerAt(e);
    if (dist(h.start, now) < CLICK) {
      const part = h.shape !== null && svg.current!.querySelector<SVGElement>(`[data-shape="${h.shape}"]`);
      if (part) pick(part, h.isMore);
      else if (!h.isMore) pickShapes([]);
      return;
    }
    const [a, b] = [toMm(h.start), toMm(now)];
    const isIn = ([x, y]: Point) =>
      x >= Math.min(a[0], b[0]) &&
      x <= Math.max(a[0], b[0]) &&
      y >= Math.min(a[1], b[1]) &&
      y <= Math.max(a[1], b[1]);
    if (tool === 'node') {
      const inside = nodesOf(shapes, picked).filter((key) => {
        const [s, c, n] = placesIn(key);
        return isIn(shapes[s]!.curves[c]![n]!.at);
      });
      setNodes(h.isMore ? [...new Set([...nodes, ...inside])] : inside);
    } else {
      const inside = shapes.flatMap(({ curves }, s) => {
        const { x, y, w, h } = bounds([{ pts: curves[0]!.map(({ at }) => at) }]);
        return isIn([x, y]) && isIn([x + w, y + h]) ? [s] : [];
      });
      pickShapes(h.isMore ? [...roots, ...inside] : inside);
    }
  }

  // ---- What is seen. ----
  const pickedNow = new Set(nodes);
  const marked = nodes.map((key) => {
    const [s, c, n] = placesIn(key);
    return { key, node: shapes[s]!.curves[c]![n]! };
  });
  const line = (from: Point, to: Point) => {
    const [[x1, y1], [x2, y2]] = [toScreen(from), toScreen(to)];
    return { x1, y1, x2, y2 };
  };
  const place = (at: Point) => `translate(${toScreen(at).join(' ')})`;
  const dot = ({ isSmooth }: CurveNode) =>
    isSmooth ? <circle r={4.5} /> : <rect x={-4} y={-4} width={8} height={8} rx={1} />;
  // Without the line back to where it began.
  const draftPath = toPathData([draft]).replace(/[LC][^LC]*Z$/, '');
  const isSharp = marked.length > 0 && marked.every(({ node }) => !node.isSmooth);
  const isSmooth = marked.length > 0 && marked.every(({ node }) => node.isSmooth);

  return (
    <>
      <div className="board" data-tool={tool} data-panning={isPanning}>
        {/* The keys are listened to in the whole window. */}
        <svg
          ref={svg}
          className="shapes"
          tabIndex={-1}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onDoubleClick={onDoubleClick}
          onPointerCancel={() => {
            held.current = null;
            setMarquee(null);
          }}
          onPointerLeave={() => setPointer(null)}
        >
          <title>{t('Bentuk hasil jiplakan')}</title>
          {room[0] > 0 && (
            <>
              <g transform={onDrawing}>
                {shapes.map((shape, s) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: their place is all they have for a name.
                  <ShapePath key={s} shape={shape} name={s} />
                ))}
                {texts.map((text, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                  <Lettering key={i} text={text} fonts={fonts}>
                    {(d) => (
                      // biome-ignore lint/a11y/useSemanticElements: a button cannot be inside an SVG.
                      <path
                        className="shape"
                        data-text={i}
                        role="button"
                        tabIndex={0}
                        aria-label={t('Teks {text}', { text: text.words })}
                        fill={text.color}
                        fillRule="evenodd"
                        d={d}
                      />
                    )}
                  </Lettering>
                ))}
                {veil > 0 && (
                  <image
                    href={photoUrl}
                    width={width}
                    height={height}
                    opacity={veil}
                    preserveAspectRatio="none"
                  />
                )}
                {picked.map((s) => (
                  <Outline key={s} d={toPathData(shapes[s]!.curves)} />
                ))}
                {text && (
                  <Lettering text={text} fonts={fonts}>
                    {(d) => <Outline d={d} />}
                  </Lettering>
                )}
                {tool === 'node' &&
                  picked.flatMap((s) =>
                    shapes[s]!.curves.map((curve, c) => {
                      const name = `${s}.${c}`;
                      return <path key={name} className="line" data-line={name} d={toPathData([curve])} />;
                    }),
                  )}
                {draft.length > 0 && <Outline d={draftPath} />}
              </g>
              {tool === 'node' && (
                <>
                  {nodesOf(shapes, picked).map((key) => {
                    const [s, c, n] = placesIn(key);
                    const { curves } = shapes[s]!;
                    const node = curves[c]![n]!;
                    const number = curves.slice(0, c).flat().length + n + 1;
                    return (
                      // biome-ignore lint/a11y/useSemanticElements: a button cannot be inside an SVG.
                      <g
                        key={key}
                        className="node"
                        data-node={key}
                        role="button"
                        tabIndex={0}
                        aria-pressed={pickedNow.has(key)}
                        aria-label={t('Titik {n} di bentuk {shape}', { n: number, shape: s + 1 })}
                        transform={place(node.at)}
                      >
                        <circle className="touch" r={8} />
                        {dot(node)}
                      </g>
                    );
                  })}
                  {marked.length <= MOST_HANDLES &&
                    marked.flatMap(({ key, node }) =>
                      (['before', 'after'] as const)
                        .filter((which) => dist(node[which], node.at) * view.s > 1)
                        .map((which) => (
                          <g key={`${key} ${which}`}>
                            <line className="arm" {...line(node.at, node[which])} />
                            <g
                              className="arm"
                              data-handle={key}
                              data-which={which}
                              transform={place(node[which])}
                            >
                              <circle className="touch" r={9} />
                              <circle r={4} />
                            </g>
                          </g>
                        )),
                    )}
                </>
              )}
              {tool === 'draw' && draft.length > 0 && (
                <>
                  {pointer && !held.current && (
                    <line className="arm" {...line(draft.at(-1)!.at, toMm(pointer))} />
                  )}
                  {draft.at(-1)!.isSmooth && (
                    <line className="arm" {...line(draft.at(-1)!.before, draft.at(-1)!.after)} />
                  )}
                  {draft.map((node, i) => (
                    <g
                      // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                      key={i}
                      className="node"
                      data-closes={i === 0 && canClose}
                      transform={place(node.at)}
                    >
                      {dot(node)}
                    </g>
                  ))}
                </>
              )}
              {marquee && (
                <rect
                  className="marquee"
                  x={Math.min(marquee[0][0], marquee[1][0])}
                  y={Math.min(marquee[0][1], marquee[1][1])}
                  width={Math.abs(marquee[1][0] - marquee[0][0])}
                  height={Math.abs(marquee[1][1] - marquee[0][1])}
                />
              )}
            </>
          )}
        </svg>
        <div className="zoom">
          <IconButton icon={ZoomOut} label={t('Perkecil')} disabled={!seen} onClick={() => zoom(1 / 1.5)} />
          <IconButton icon={ZoomIn} label={t('Perbesar')} onClick={() => zoom(1.5)} />
          <IconButton
            icon={Maximize}
            label={t('Paskan ke layar')}
            disabled={!seen}
            onClick={() => setSeen(null)}
          />
        </div>
      </div>
      <div className="settings">
        <section>
          <div className="heading">
            <h2>{t('Rapikan')}</h2>
            <Info topic={t('Rapikan')}>
              <p>
                {t(
                  'Gulir untuk menggeser pandangan ke atas, bawah, kiri, dan kanan, atau tahan Spasi lalu tarik. Untuk memperbesar, cubit trackpad atau gulir sambil menahan {key}.',
                  { key: shortcut('').trim() },
                )}
              </p>
              <p>{t('Tombol panah menggeser yang dipilih 0,1 mm, dengan Shift 1 mm.')}</p>
              <p>
                {t(
                  'Titik kotak adalah sudut lancip, titik bulat halus. Gagang di kiri dan kanan titik mengatur lengkungannya.',
                )}
              </p>
              <p>{t('Tombol cepat: V untuk Pilih, A untuk Titik, P untuk Pena.')}</p>
            </Info>
          </div>
          <div className="segments three" role="radiogroup" aria-label={t('Alat')}>
            {TOOLS.map(([name, label, Icon, letter]) => (
              <label key={name} title={`${t(label)} (${letter})`}>
                <input type="radio" name="tool" checked={tool === name} onChange={() => choose(name)} />
                <span>
                  <Icon size={15} aria-hidden="true" />
                  {t(label)}
                </span>
              </label>
            ))}
          </div>
          {tool === 'pick' &&
            (text ? (
              <WordsPanel
                key={pickedText}
                text={text}
                fonts={fonts}
                onChange={(to) => changeText(pickedText!, to, String(Object.keys(to)))}
                onRemove={remove}
              >
                <Paint
                  label={t('Warna teks')}
                  value={text.color}
                  colors={colors}
                  onChange={(color) => changeText(pickedText!, { color }, 'color')}
                />
              </WordsPanel>
            ) : roots.length ? (
              <>
                <p className="hint">{t('Bentuk yang dipilih: {n}.', { n: roots.length })}</p>
                <Paint
                  label={t('Warna bentuk')}
                  value={shapes[roots[0]!]!.color}
                  colors={colors}
                  onChange={(color) => put(paintShapes(shapes, roots, color), 'paint')}
                />
                <div className="grid">
                  <button type="button" onClick={smoothen}>
                    {t('Haluskan')}
                  </button>
                  <button type="button" className="danger" onClick={remove}>
                    {t('Hapus')}
                  </button>
                </div>
              </>
            ) : (
              <p className="hint">
                {t('Klik bentuk untuk memilihnya, atau tarik kotak di sekeliling beberapa bentuk.')}
              </p>
            ))}
          {tool === 'node' &&
            (!picked.length ? (
              <p className="hint">{t('Klik bentuk yang mau dirapikan. Titiknya lalu terlihat.')}</p>
            ) : !nodes.length ? (
              <p className="hint">
                {t(
                  'Klik titik untuk memilihnya, atau tarik kotak di sekeliling beberapa titik. Klik dua kali pada titik mengubahnya jadi halus atau lancip. Klik garisnya untuk menambah titik.',
                )}
              </p>
            ) : (
              <>
                <p className="hint">{t('Titik yang dipilih: {n}.', { n: nodes.length })}</p>
                <div className="segments two" role="radiogroup" aria-label={t('Jenis titik')}>
                  {(
                    [
                      [false, 'Lancip', isSharp],
                      [true, 'Halus', isSmooth],
                    ] as const
                  ).map(([to, label, checked]) => (
                    <label key={label}>
                      <input
                        type="radio"
                        name="node"
                        checked={checked}
                        onChange={() => change((curve, picked) => setSmooth(curve, picked, to), true)}
                      />
                      <span>{t(label)}</span>
                    </label>
                  ))}
                </div>
                <div className="grid">
                  <button type="button" disabled={nodes.length < 2} onClick={smoothen}>
                    {t('Haluskan')}
                  </button>
                  <button type="button" disabled={nodes.length < 2} onClick={() => change(straighten)}>
                    {t('Luruskan garis')}
                  </button>
                </div>
                <button type="button" className="danger" onClick={remove}>
                  {t('Hapus titik')}
                </button>
              </>
            ))}
          <p className="hint" aria-live="polite">
            {rigid === chosenNow &&
              t(
                'Tidak ada lagi yang bisa dihaluskan di sini. Untuk satu bagian saja, pilih beberapa titiknya dengan alat Titik.',
              )}
          </p>
          {tool === 'draw' && (
            <>
              <p className="hint">
                {t(
                  'Klik untuk titik lancip, tarik untuk titik halus. Klik titik pertama, atau tekan Enter, untuk menutup bentuknya. Esc membatalkannya.',
                )}
              </p>
              <Paint
                label={t('Warna bentuk')}
                value={newColor ?? colors[0] ?? NEW_COLOR}
                colors={colors}
                onChange={setNewColor}
              />
            </>
          )}
        </section>
        {tool === 'pick' && roots.length > 0 && (
          <FindFont shapes={shapes} roots={roots} fonts={fonts} addFonts={addFonts} onFound={replace} />
        )}
        <section>
          <RangeField label={t('Bandingkan dengan foto')} value={veil} min={0} max={1} onChange={setVeil} />
        </section>
      </div>
    </>
  );
}

interface PaintProps {
  label: string;
  value: string;
  /** What is in the drawing already. */
  colors: string[];
  onChange: (color: string) => void;
}
function Paint({ label, value, colors, onChange }: PaintProps) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="paints">
        {colors.map((color) => (
          <button
            key={color}
            type="button"
            className="swatch"
            style={{ background: color }}
            aria-label={`${t(colorName(color))} ${color}`}
            aria-pressed={color === value}
            onClick={() => onChange(color)}
          />
        ))}
        <label className="color">
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
          <span>{t('Warna lain')}</span>
        </label>
      </div>
    </fieldset>
  );
}
