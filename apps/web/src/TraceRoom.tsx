import {
  type ColorShape,
  isUsable,
  joinColors,
  type LabelShape,
  MAX_LAYERS,
  type Pixels,
  type Separation,
  toPathData,
} from '@jinka/core';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { fromBase64, toBase64 } from './base64';
import { colorName } from './colors';
import { FrameEditor } from './FrameEditor';
import { CheckField, LengthField, NumberField, RangeField } from './fields';
import { commit, type History, start, type undo } from './history';
import { Info } from './Info';
import { t } from './i18n';
import { inWorker } from './layers';
import { openPhoto, urlOf } from './pictures';
import { Room } from './Room';
import { ShapeEditor } from './ShapeEditor';
import type { LengthUnit } from './settings';
import {
  choose,
  type Drawing,
  type Edited,
  edgeOf,
  firstSpec,
  heightOf,
  NO_TEXTS,
  pixelsOf,
  ratioOf,
  SMOOTHNESS,
  speckOf,
  type TracedText,
  type TraceSpec,
  toImageData,
  wholeFrame,
  worded,
} from './traced';
import { type FontShelf, Lettering } from './WordsPanel';

interface TraceRoomProps extends FontShelf {
  /** An image file. */
  data: Uint8Array;
  unit: LengthUnit;
  onCancel: () => void;
  onDone: (drawing: Drawing, texts: TracedText[]) => void;
  onError: (e: unknown) => void;
}

/** What is changed in the first step. */
const STRAIGHTEN = new Set<keyof TraceSpec>(['frame', 'width', 'ratio']);
/** Moving a slider should not start it over and over. */
const DELAY_MS = 150;

/** What was worked out for `wanted`. Until that is there, `last` is what was there before. */
function useResult<W, R>(wanted: W | null, work: (wanted: W) => Promise<R>, onError: (e: unknown) => void) {
  const [done, setDone] = useState<{ of: W; result: R | null } | null>(null);
  const now = useRef({ work, onError });
  now.current = { work, onError };
  useEffect(() => {
    if (!wanted) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      let result: R | null = null;
      try {
        result = await now.current.work(wanted);
      } catch (e) {
        if (!isGone) now.current.onError(e);
      }
      if (!isGone) setDone({ of: wanted, result });
    }, DELAY_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [wanted]);
  const isReady = done !== null && done.of === wanted;
  return { last: done?.result ?? null, result: isReady ? done.result : null, isBusy: !!wanted && !isReady };
}

const countOf = (shapes: ColorShape[], texts: TracedText[]) =>
  [
    t('Jumlah bentuk: {n}.', { n: shapes.length }),
    ...(texts.length ? [t('Jumlah teks: {n}.', { n: texts.length })] : []),
  ].join(' ');

function toCanvas(pixels: Pixels): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [pixels.width, pixels.height];
  canvas.getContext('2d')!.putImageData(toImageData(pixels), 0, 0);
  return canvas;
}

/** Everything about turning a photo into colored shapes. Nothing is in the design until it is done. */
export function TraceRoom({ data, unit, onCancel, onDone, onError, ...shelf }: TraceRoomProps) {
  const [photo, setPhoto] = useState<ImageData | null>(null);
  const [history, setHistory] = useState<History<TraceSpec> | null>(null);
  /** Straighten, color, or edit. */
  const [step, setStep] = useState(0);
  /** How much of the photo lies over the shapes. */
  const [veil, setVeil] = useState(0);
  const now = useRef({ onCancel, onError });
  now.current = { onCancel, onError };
  useEffect(() => {
    openPhoto(data).then(
      (pixels) => {
        setPhoto(pixels);
        setHistory(start(firstSpec(pixels.width, pixels.height)));
      },
      (e) => {
        now.current.onCancel();
        now.current.onError(e);
      },
    );
  }, [data]);

  const spec = history?.present;
  const change = (to: Partial<TraceSpec>, key?: string) => {
    const at = Date.now();
    setHistory((h) => h && commit(h, { ...h.present, ...to }, key, at));
  };
  function undoOrRedo(update: typeof undo) {
    if (!history) return;
    const next = update(history);
    setHistory(next);
    // To where one sees what has changed.
    const isOther = (key: keyof TraceSpec) => next.present[key] !== history.present[key];
    const changed = (Object.keys(next.present) as (keyof TraceSpec)[]).filter(isOther);
    if (changed.some((key) => STRAIGHTEN.has(key))) setStep(0);
    else if (changed.some((key) => key !== 'edited')) setStep(1);
    else if (changed.length) setStep(2);
  }

  const photoUrl = useMemo(() => photo && urlOf(toCanvas(photo), 'image/webp'), [photo]);

  // One after the other, so a new number of colors does not make the photo flat again.
  const { frame, isEven, count, smoothness } = spec ?? {};
  const [w, h] = spec ? pixelsOf(spec) : [0, 0];
  const isPastFrame = step > 0;
  const isFrameFine = frame !== undefined && isUsable(frame);
  const flatWanted = useMemo(
    () => (isPastFrame && photo && frame && isFrameFine ? { photo, frame, w, h, isEven: isEven! } : null),
    [isPastFrame, photo, frame, isFrameFine, w, h, isEven],
  );
  const flat = useResult(
    flatWanted,
    async ({ photo, frame, w, h, isEven }) => {
      const made = await inWorker('makeFlat', photo, frame, w, h, isEven);
      return { ...made, url: urlOf(toCanvas(made.flat), 'image/webp') };
    },
    onError,
  );
  const scale = spec ? spec.width / w : 1;
  const speck = spec ? speckOf(spec) : 1;
  const edge = spec ? edgeOf(spec) : 0;
  const splitWanted = useMemo(
    () => (flat.result && count ? { ready: flat.result.ready, count, scale, speck, edge } : null),
    [flat.result, count, scale, speck, edge],
  );
  const split = useResult(
    splitWanted,
    ({ ready, ...options }) => inWorker('separate', ready, options) as Promise<Separation>,
    onError,
  );
  const isPaper = flat.last?.isPaper ?? false;
  const chosen = spec && split.last && choose(split.last.palette, spec, isPaper);
  // Only what changes the shapes, so that another color is there at once.
  const joined = JSON.stringify(chosen?.joined ?? []);
  const leftOut = chosen?.found.flatMap(({ from, isIn }) => (isIn ? [] : from)).join() ?? '';
  const shapesWanted = useMemo(
    () =>
      split.result && smoothness
        ? { picture: split.result, joined, leftOut, scale, tolerance: smoothness }
        : null,
    [split.result, joined, leftOut, scale, smoothness],
  );
  const traced = useResult(
    shapesWanted,
    async ({ picture, joined, leftOut, scale, tolerance }) => {
      const merged = joinColors(picture, JSON.parse(joined));
      const skipped = leftOut.split(',').map((color) => merged.palette.indexOf(color) + 1);
      const shapes: LabelShape[] = await inWorker('shapesOf', merged, { scale, tolerance, skipped });
      return { shapes, palette: merged.palette };
    },
    onError,
  );

  const size = spec && { w: spec.width, h: heightOf(spec) };
  const last = traced.last;
  const colors = JSON.stringify(chosen?.found.map(({ from, color }) => [from, color]) ?? []);
  const made = useMemo(() => {
    const colorOf = new Map<string, string>(JSON.parse(colors));
    return (last?.shapes ?? []).map(({ label, curves }): ColorShape => {
      const from = last!.palette[label - 1]!;
      return { curves, color: colorOf.get(from) ?? from };
    });
  }, [last, colors]);
  const byHand = spec?.edited;
  const edited = useMemo(() => byHand ?? { shapes: made, texts: NO_TEXTS }, [byHand, made]);
  const { shapes } = edited;
  const texts = worded(edited.texts);
  const isEmpty = !shapes.length && !texts.length;
  const isBusy = flat.isBusy || split.isBusy || traced.isBusy;

  function finish() {
    if (!size || !flat.last) return;
    const photo = fromBase64(flat.last.url.split(',')[1]!);
    onDone({ shapes, width: size.w, height: size.h, photo }, texts);
  }

  const set = (to: Partial<TraceSpec>) => change({ ...to, edited: null }, String(Object.keys(to)));
  return (
    <Room
      title={t('Jiplak dari foto')}
      steps={{ names: [t('1. Luruskan'), t('2. Warna'), t('3. Rapikan')], at: step }}
      history={history}
      onStep={undoOrRedo}
      hasWork={spec?.edited != null}
      onCancel={onCancel}
    >
      {step === 2 && spec && size && flat.last && !isBusy ? (
        <ShapeEditor
          {...shelf}
          edited={edited}
          width={size.w}
          height={size.h}
          photoUrl={flat.last.url}
          onChange={(edited, key) => change({ edited }, key)}
        />
      ) : (
        <>
          <div className="board">
            {spec && photo && step === 0 && (
              <FrameEditor
                url={photoUrl!}
                width={photo.width}
                height={photo.height}
                frame={spec.frame}
                onChange={(frame, key) => change({ frame, edited: null }, key)}
              />
            )}
            {size && step === 1 && (
              <svg
                className="traced"
                viewBox={`0 0 ${size.w} ${size.h}`}
                role="img"
                aria-label={t('Hasil jiplakan')}
                aria-busy={isBusy}
              >
                {shapes.map(({ color, curves }, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: they have no name, and all change together.
                  <path key={i} fill={color} fillRule="evenodd" d={toPathData(curves)} />
                ))}
                {texts.map((text, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                  <Lettering key={i} text={text} fonts={shelf.fonts}>
                    {(d) => <path fill={text.color} fillRule="evenodd" d={d} />}
                  </Lettering>
                ))}
                {flat.last && veil > 0 && (
                  <image
                    href={flat.last.url}
                    width={size.w}
                    height={size.h}
                    opacity={veil}
                    preserveAspectRatio="none"
                  />
                )}
              </svg>
            )}
            {(!spec || (isBusy && (step === 2 || !shapes.length))) && (
              <p className="hint working">{t('Menghitung…')}</p>
            )}
          </div>
          <div className="settings">
            {spec?.edited && (
              <p className="hint edited">
                {t(
                  'Bentuknya sudah kamu rapikan. Kalau setelan di sini diubah, semua bentuk dibuat ulang. Urungkan mengembalikannya.',
                )}
              </p>
            )}
            {spec && step === 0 && (
              <Straighten spec={spec} unit={unit} isFine={isFrameFine} onChange={set}>
                <button type="button" onClick={() => set({ frame: wholeFrame(photo!.width, photo!.height) })}>
                  {t('Pakai seluruh foto')}
                </button>
              </Straighten>
            )}
            {spec && step === 1 && (
              <Colors
                spec={spec}
                unit={unit}
                found={chosen?.found ?? []}
                isEven={spec.isEven ?? isPaper}
                veil={veil}
                onVeil={setVeil}
                onChange={set}
              />
            )}
          </div>
        </>
      )}
      <footer>
        {step > 0 && (
          <div className={step === 1 ? 'grid' : undefined}>
            <button type="button" onClick={() => setStep(step - 1)}>
              <ArrowLeft size={17} aria-hidden="true" />
              {t('Kembali')}
            </button>
            {step === 1 && (
              <button type="button" disabled={isBusy || isEmpty} onClick={() => setStep(2)}>
                {t('Rapikan')}
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        {step > 0 ? (
          <>
            <p className="hint" aria-live="polite">
              {isBusy
                ? t('Menghitung…')
                : !isEmpty
                  ? countOf(shapes, texts)
                  : spec?.edited
                    ? t('Tidak ada bentuk lagi.')
                    : t('Tidak ada bentuk yang terbaca. Tambah jumlah warna atau ikutkan warna lain.')}
            </p>
            <button type="button" className="strong" disabled={isBusy || isEmpty} onClick={finish}>
              <Check size={17} aria-hidden="true" />
              {t('Masukkan ke desain')}
            </button>
          </>
        ) : (
          <button type="button" className="strong" disabled={!isFrameFine} onClick={() => setStep(1)}>
            {t('Lanjut')}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
      </footer>
    </Room>
  );
}

interface EditRoomProps extends FontShelf {
  drawing: Drawing;
  onCancel: () => void;
  onDone: (drawing: Drawing, texts: TracedText[]) => void;
}

/** For what was traced before. Its photo and colors are settled, so there are only the shapes. */
export function EditRoom({ drawing, onCancel, onDone, ...shelf }: EditRoomProps) {
  const [history, setHistory] = useState(() => start<Edited>({ shapes: drawing.shapes, texts: NO_TEXTS }));
  const { shapes } = history.present;
  const texts = worded(history.present.texts);
  const isEmpty = !shapes.length && !texts.length;
  const photoUrl = useMemo(() => `data:image/webp;base64,${toBase64(drawing.photo)}`, [drawing]);
  return (
    <Room
      title={t('Edit titik')}
      history={history}
      onStep={(update) => setHistory((h) => update(h))}
      hasWork={history.past.length > 0}
      onCancel={onCancel}
    >
      <ShapeEditor
        {...shelf}
        edited={history.present}
        width={drawing.width}
        height={drawing.height}
        photoUrl={photoUrl}
        onChange={(next, key) => {
          const at = Date.now();
          setHistory((h) => commit(h, next, key, at));
        }}
      />
      <footer>
        <p className="hint" aria-live="polite">
          {isEmpty ? t('Tidak ada bentuk lagi.') : countOf(shapes, texts)}
        </p>
        <button
          type="button"
          className="strong"
          disabled={isEmpty || !history.past.length}
          onClick={() => onDone({ ...drawing, shapes }, texts)}
        >
          <Check size={17} aria-hidden="true" />
          {t('Simpan perubahan')}
        </button>
      </footer>
    </Room>
  );
}

interface PanelProps {
  spec: TraceSpec;
  unit: LengthUnit;
  onChange: (to: Partial<TraceSpec>) => void;
}

function Straighten({
  spec,
  unit,
  isFine,
  onChange,
  children,
}: PanelProps & { isFine: boolean; children: ReactNode }) {
  return (
    <section>
      <div className="heading">
        <h2>{t('Luruskan')}</h2>
        <Info topic={t('Luruskan')}>
          <p>
            {t(
              'Titik bulat di tengah sisi untuk permukaan yang melengkung, misalnya stiker di tiang atau botol. Biarkan saja kalau permukaannya datar.',
            )}
          </p>
          <p>
            {t(
              'Kotak-kotak di foto menunjukkan hasilnya nanti. Kalau garisnya sejajar dengan tulisan di foto, pojoknya sudah pas.',
            )}
          </p>
          <p>
            {t('Tombol panah menggeser titik yang dipilih sedikit demi sedikit, dengan Shift lebih jauh.')}
          </p>
        </Info>
      </div>
      <p className="hint">
        {t(
          'Tarik keempat pojok ke pojok stiker atau kertas di foto. Yang di luar garis tidak ikut dijiplak.',
        )}
      </p>
      {!isFine && (
        <p className="hint" role="alert" data-bad="true">
          {t('Pojoknya bersilangan. Urutkan lagi: kiri atas, kanan atas, kanan bawah, kiri bawah.')}
        </p>
      )}
      <div className="grid">
        <LengthField
          unit={unit}
          label={t('Lebar sebenarnya')}
          value={spec.width}
          min={5}
          max={2000}
          onChange={(width) => onChange({ width })}
        />
        <LengthField
          unit={unit}
          label={t('Tinggi sebenarnya')}
          value={heightOf(spec)}
          min={1}
          max={5000}
          onChange={(height) => onChange({ ratio: height / spec.width })}
        />
      </div>
      <p className="hint">{t('Tingginya ditebak dari foto. Ubah kalau kamu tahu ukuran aslinya.')}</p>
      {spec.ratio !== null && Math.abs(spec.ratio - ratioOf({ ...spec, ratio: null })) > 0.005 && (
        <button type="button" onClick={() => onChange({ ratio: null })}>
          {t('Tebak lagi tingginya')}
        </button>
      )}
      {children}
    </section>
  );
}

interface ColorsProps extends PanelProps {
  found: { from: string; color: string; isIn: boolean }[];
  isEven: boolean;
  veil: number;
  onVeil: (veil: number) => void;
}

function Colors({ spec, unit, found, isEven, veil, onVeil, onChange }: ColorsProps) {
  const nameOf = (color: string, i: number) => `${i + 1} (${t(colorName(color))})`;
  return (
    <>
      <section>
        <div className="heading">
          <h2>{t('Warna')}</h2>
          <Info topic={t('Warna')}>
            <p>
              {t(
                'Hitung warna di gambar aslinya, termasuk latarnya. Kalau terlalu banyak, bayangan ikut menjadi warna sendiri.',
              )}
            </p>
            <p>
              {t(
                'Matikan warna yang tidak perlu dicetak atau dipotong, misalnya kertasnya. Lubang di dalam huruf ikut terbuka.',
              )}
            </p>
          </Info>
        </div>
        <NumberField
          label={t('Jumlah warna')}
          unit={t('warna')}
          value={spec.count}
          min={2}
          max={MAX_LAYERS}
          onChange={(count) => onChange({ count: Math.round(count) })}
        />
        <ul className="found">
          {found.map(({ from, color, isIn }, i) => (
            <li key={from}>
              <CheckField
                checked={isIn}
                onChange={(isIn) => {
                  const rest = found.filter((other) => !other.isIn && other.from !== from);
                  onChange({ skipped: [...rest.map((other) => other.from), ...(isIn ? [] : [from])] });
                }}
              >
                {t('Warna {name}', { name: nameOf(color, i) })}
              </CheckField>
              <div className="color">
                <input
                  type="color"
                  aria-label={t('Ganti warna {name}', { name: nameOf(color, i) })}
                  value={color}
                  disabled={!isIn}
                  onChange={(e) => onChange({ colors: { ...spec.colors, [from]: e.target.value } })}
                />
              </div>
            </li>
          ))}
        </ul>
        <CheckField checked={isEven} onChange={(isEven) => onChange({ isEven })}>
          {t('Ratakan cahaya (gambar di kertas)')}
        </CheckField>
      </section>
      <section>
        <h2>{t('Garis')}</h2>
        <RangeField
          label={t('Kehalusan garis')}
          value={spec.smoothness}
          {...SMOOTHNESS}
          onChange={(smoothness) => onChange({ smoothness })}
        />
        <LengthField
          unit={unit}
          label={t('Buang bintik di bawah')}
          value={speckOf(spec)}
          min={0.1}
          max={50}
          onChange={(speck) => onChange({ speck })}
        />
        <RangeField label={t('Bandingkan dengan foto')} value={veil} min={0} max={1} onChange={onVeil} />
      </section>
    </>
  );
}
