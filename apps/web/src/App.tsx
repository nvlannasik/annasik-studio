import {
  applyMatrix,
  bladePaths,
  bounds,
  buildJob,
  type Command,
  copyPlaces,
  cutUntil,
  dist,
  EncodeError,
  type EncodeOptions,
  encode,
  encodeDrawing,
  extent,
  footprint,
  laserOffset,
  liftBlade,
  MARK_ARM_MM,
  MAX_FEED_MM,
  MAX_TOOL_MM,
  type Matrix,
  overlaps,
  type Path,
  type Point,
  penDrawing,
  placeOn,
  placePaths,
  RegisterError,
  register,
  runsOver,
  sameSheet,
  shapesToSvg,
  testBox,
  testShape,
  toPlt,
  toSvg,
  unitsOf,
} from '@jinka/core';
import {
  MachineSession,
  openSerialPort,
  openSimulator,
  openUsbDevice,
  requestUsbDevice,
  type SessionEvent,
  SLOWDOWN,
} from '@jinka/transport';
import {
  IdCard,
  ImageDown,
  Info as InfoIcon,
  Layers,
  Printer,
  Scissors,
  Shapes,
  Shirt,
  SlidersHorizontal,
  Table,
  TriangleAlert,
  Video,
  X,
} from 'lucide-react';
import { Tabs } from 'radix-ui';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { loadSaved, saveOpen } from './autosave';
import { CardFooter } from './CardFooter';
import { CardPager } from './CardPager';
import { CardPanel } from './CardPanel';
import { CardTest } from './CardTest';
import { CostPanel } from './CostPanel';
import { cardSnapLines, pageOf, paperOf, safeOf } from './card';
import { colorName, isPrintable, printBoxOf } from './colors';
import { DataPanel } from './DataPanel';
import { DrawingPanel } from './DrawingPanel';
import { ImagePanel } from './ImagePanel';
import { Inspector } from './Inspector';
import { setLanguage, t, tKnown } from './i18n';
import { importSvg } from './importSvg';
import { LaserPanel } from './LaserPanel';
import { LayerPanel } from './LayerPanel';
import { arrangeLayer, isUnpainted, useLayers, withoutFrame } from './layers';
import { MachinePanel } from './MachinePanel';
import { MockupPanel } from './MockupPanel';
import { MockupView } from './MockupView';
import { coversMark, MARK_PLACES, marksOn, REGISTER_PROBLEMS } from './marks';
import { NameList } from './NameList';
import { ObjectList } from './ObjectList';
import { PhotoPanel } from './PhotoPanel';
import { Preview } from './Preview';
import { PrintCut } from './PrintCut';
import { PrintSheet } from './PrintSheet';
import { ProcessPanel, type Run } from './ProcessPanel';
import { artOf, loadPhoto, shrinkPhoto } from './pictures';
import { type Project, readProject, writeProject } from './project';
import { QrPanel } from './QrPanel';
import { Rich } from './Rich';
import { StickerPanel } from './StickerPanel';
import { SvgPanel } from './SvgPanel';
import {
  changeAs,
  changeKind,
  clampsFor,
  hasPrintedMarks,
  heldLengthOf,
  isPrintCut,
  isTransfer,
  KINDS,
  LOOSE_MM,
  loadSettings,
  needsMirror,
  originOnRuler,
  paperPlaceOf,
  reachOf,
  roomToPack,
  type Settings,
  saveSettings,
  toJobOptions,
  toMachine,
  toPacing,
} from './settings';
import { jpgOf, useArts } from './shirt';
import { steadySleep } from './steadySleep';
import { loadArt, readArt } from './svgPicture';
import { TextPanel } from './TextPanel';
import { TopBar, type View } from './TopBar';
import { EditRoom, TraceRoom } from './TraceRoom';
import { explainProblem, format, formatDuration, type Limits, messageOf, withUnit } from './text';
import type { Drawing, TracedText } from './traced';
import {
  type Content,
  type DesignObject,
  nameOf,
  type ShirtSide,
  scaleOf,
  sideOf,
  useDesign,
} from './useDesign';
import { useStickers } from './useStickers';
import { useUpdate } from './useUpdate';

/** Loaded when it is first opened: three.js is as large as the rest of the app. */
const MachineView = lazy(() => import('./MachineView').then((m) => ({ default: m.MachineView })));
const ShirtTurner = lazy(() => import('./ShirtTurner').then((m) => ({ default: m.ShirtTurner })));
const TABS = [
  ['object', 'Objek', Shapes],
  ['material', 'Bahan', Layers],
  ['machine', 'Mesin', SlidersHorizontal],
] as const;
const SHIRT_TAB = ['shirt', 'Kaos', Shirt] as const;
const CARD_TABS = [TABS[0], ['data', 'Data', Table], ['print', 'Cetak', Printer]] as const;
type Tab = (typeof TABS)[number][0] | 'shirt' | 'data' | 'print';
/** A sheet of stickers is cut too. */
const STICKER_TABS = [...CARD_TABS, TABS[2]] as const;
const NONE: DesignObject[] = [];
const ignore = () => {};
const ORIGIN: Point = [0, 0];

/** Whether a print of one is also right for the other. */
const looksSame = (a: DesignObject, b: DesignObject) =>
  (Object.keys({ ...a, ...b }) as (keyof DesignObject)[]).every(
    (key) => key === 'hidden' || key === 'group' || a[key] === b[key],
  );

/** Of the design that is cut, also while a card is on the screen. It is saved with either of them. */
function useMaterial(s: Settings): Project['material'] {
  const { materialWidth, isSheet, materialLength, margin, gap, weedBox, printCut, hasMarks } = s;
  return useMemo(
    () => ({ materialWidth, isSheet, materialLength, margin, gap, weedBox, printCut, hasMarks }),
    [materialWidth, isSheet, materialLength, margin, gap, weedBox, printCut, hasMarks],
  );
}

export function App() {
  const [stored, setSettings] = useState(loadSettings);
  // Before anything is written below. Everything is drawn again when this setting changes.
  setLanguage(stored.uiLanguage);
  const [status, setStatus] = useState({
    text: t('Tambah gambar, teks, atau bentuk, atau hubungkan mesin lalu tes huruf F.'),
    bad: false,
  });
  const [designView, setView] = useState<Exclude<View, 'card'>>('material');
  const [chosenTab, setTab] = useState<Tab>('object');
  const shirtCanvas = useRef<HTMLCanvasElement>(null);
  const [isMeasuring, setIsMeasuring] = useState(false);
  const [is3d, setIs3d] = useState(false);
  const [hasWindow, setHasWindow] = useState(true);
  /** While a film of the turning shirt is made. */
  const [filming, setFilming] = useState<AbortController | null>(null);
  /** Which side of the shirt or the card is on the screen. */
  const [isBack, setIsBack] = useState(false);
  /** What the machine is doing. Stays until the user has seen how it ended. */
  const [run, setRun] = useState<Run | null>(null);
  const changeRun = (change: Partial<Run>) => setRun((r) => r && { ...r, ...change });
  /** The design that was just cut, until the rest of the material is used. */
  const [cut, setCut] = useState<{ length: number; ids: number[]; places: Point[] } | null>(null);
  const [details, setDetails] = useState<string>();
  const [dragging, setDragging] = useState(false);
  /** The photo that is being traced, over everything else. */
  const [tracing, setTracing] = useState<{ file: string; data: Uint8Array } | null>(null);
  /** What was traced before, and is open to be changed. */
  const [editing, setEditing] = useState<{ id: number; drawing: Drawing } | null>(null);
  /** Kept when the names were made, for when that is undone. The key closes the list again. */
  const [names, setNames] = useState({ list: '', key: 0 });
  const fileInput = useRef<HTMLInputElement>(null);
  const traceInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const device = useRef<USBDevice | SerialPort | null>(null);

  const say = (text: string, bad = false) => setStatus({ text, bad });
  const onEvent = (e: SessionEvent) => {
    if (e.type === 'state') setMachine(e.state);
    else if (e.type === 'progress')
      changeRun({ ratio: e.ratio, left: e.left, isSent: e.isSent, isStalled: false });
    else if (e.type === 'stalled') {
      changeRun({ isStalled: true });
      const advice =
        settings.link === 'usb'
          ? t(
              'Mesin belum menerima data. Pastikan mesin online. Jika diam sejak awal, tekan Batalkan, nyalakan sinyal aktivasi serial di Pengaturan mesin, lalu hubungkan ulang.',
            )
          : t(
              'Mesin belum menerima data. Pastikan mesin online. Jika diam sejak awal, tekan Batalkan, ubah Flow control ke “Tidak ada”, lalu hubungkan ulang.',
            );
      say(advice, true);
    } else if (e.action === 'send')
      say(
        t('Pengiriman terputus: {reason}. Cek kabel, lalu hubungkan ulang.', { reason: tKnown(e.reason) }),
        true,
      );
    else {
      const reason = e.reason === 'timeout' ? t('mesin tidak menerima data') : tKnown(e.reason);
      say(
        t('Pisau tidak bisa digeser: {reason}. Pastikan mesin online, lalu hubungkan ulang.', { reason }),
        true,
      );
    }
  };
  const latestOnEvent = useRef(onEvent);
  latestOnEvent.current = onEvent;
  const [session] = useState(() => new MachineSession((e) => latestOnEvent.current(e), steadySleep));
  const [machine, setMachine] = useState(session.state);
  const hasUpdate = useUpdate();
  // Closing the window would stop the cut halfway.
  useEffect(() => {
    if (!machine.busy) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [machine.busy]);

  const changeSettings = (change: Partial<Settings>) =>
    setSettings((s) =>
      isSheetOfStickers
        ? changeAs(s, 'print', change)
        : {
            ...s,
            // Another size is another sheet.
            ...(('materialWidth' in change || 'materialLength' in change) && { hasMarks: false }),
            ...change,
          },
    );
  useEffect(() => saveSettings(stored), [stored]);

  const { theme, uiLanguage } = stored;
  const isDark =
    theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  // Before the pictures are drawn, which read their colors from the page.
  useLayoutEffect(() => {
    document.documentElement.lang = uiLanguage;
    document.documentElement.dataset.theme = theme;
    // The title bar of the installed app.
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = isDark
      ? '#17191e'
      : '#ffffff';
  }, [theme, isDark, uiLanguage]);

  useEffect(() => {
    const controller = new AbortController();
    const unplugged = (gone: unknown) => {
      if (!device.current || gone !== device.current) return;
      device.current = null;
      session.unplugged();
      setStatus({ text: t('Kabel mesin terlepas. Pasang lagi, lalu hubungkan ulang.'), bad: true });
    };
    navigator.usb?.addEventListener('disconnect', (e) => unplugged(e.device), { signal: controller.signal });
    navigator.serial?.addEventListener('disconnect', (e) => unplugged(e.target), {
      signal: controller.signal,
    });
    return () => controller.abort();
  }, [session]);

  const fail = (e: unknown) => say(messageOf(e), true);
  const design = useDesign(fail, isBack, designView === 'mockup');
  const { all, card } = design;
  // Undo can lead from a card to a design and back, so what does not fit is left out here.
  const view = card ? 'material' : designView;
  const tabs = card
    ? stored.cardSticker
      ? STICKER_TABS
      : CARD_TABS
    : view === 'mockup'
      ? [SHIRT_TAB, ...TABS]
      : TABS;
  const tab: Tab = tabs.some(([id]) => id === chosenTab) ? chosenTab : 'object';
  /** The card is changed in the other tabs. This is what is printed and cut of it, so nothing on it can be changed. */
  const isSheetOfStickers = !!card && stored.cardSticker && (tab === 'print' || tab === 'machine');
  /** The card that is on the screen itself. */
  const page = isSheetOfStickers ? null : card;
  const { selected, mirror, copies, pieces, layers, mockup, fonts } = design;
  const stickers = useStickers(design, stored, isSheetOfStickers, fail);
  const {
    objects,
    shown: active,
    chosen,
  } = isSheetOfStickers ? { objects: stickers.objects, shown: stickers.objects, chosen: NONE } : design;

  const { undo, redo } = design;
  const changeView = (to: View) => {
    if ((to === 'card') !== !!card) {
      design.showCard(to === 'card');
      setIsBack(false);
      setTab('object');
      say(
        to === 'card'
          ? t('Kartu dibuka. Desain untuk dipotong tetap ada di Bahan.')
          : t('Desain untuk dipotong dibuka. Kartunya tetap ada di Kartu.'),
      );
    }
    if (to === 'card') return;
    setView(to);
    if (to === 'mockup') setTab('shirt');
    else if (chosenTab === 'shirt') setTab('object');
  };
  const side = sideOf(mockup, isBack);
  const changeSide = (to: Partial<ShirtSide>, key?: string) => design.changeMockup(to, isBack, key);

  /** One color of the design is cut at a time, each from a material of its own. */
  const isLayered = stored.kind === 'polyflex' && layers.isOn;
  const { hasFrame } = layers;
  const settings = useMemo<Settings>(
    () =>
      isSheetOfStickers
        ? stickers.settings
        : card
          ? // Its page has the bleed instead of a margin, and objects may touch each other.
            { ...stored, margin: 0, gap: 0, printCut: false, printMarks: false }
          : isLayered
            ? // Nothing is printed on it, and the frame already does what the weeding box is for.
              { ...stored, printCut: false, printMarks: false, weedBox: stored.weedBox && !hasFrame }
            : stored,
    [stored, card, isSheetOfStickers, stickers.settings, isLayered, hasFrame],
  );

  const { materialWidth, isSheet, materialLength, margin, gap, hasMarks } = settings;
  const { content, away } = design;
  const material = useMaterial(stored);
  const snapshot = useMemo(
    () =>
      async (of: Content): Promise<Project> => {
        const used = new Set(of.objects.map((o) => o.text?.spec.fontId));
        const own = fonts.filter((f) => f.group !== 'Bawaan' && used.has(f.id));
        return {
          ...of,
          material,
          fonts: await Promise.all(own.map(async ({ id, name, load }) => ({ id, name, data: await load() }))),
        };
      },
    [fonts, material],
  );
  /** Also makes its fonts available. */
  function contentOf({ fonts, material: _, ...content }: Project): Content {
    design.addFonts(fonts.map((f) => ({ ...f, group: 'Unggahan', load: async () => f.data })));
    return content;
  }

  // Nothing is saved before the last design is back, so an empty start cannot overwrite it.
  const [isRestored, setIsRestored] = useState(false);
  const restore = useRef((project: Project, other: Project | null) =>
    // Never two of the same kind.
    design.restore(contentOf(project), other && !other.card !== !project.card ? contentOf(other) : null),
  );
  useEffect(() => {
    let isGone = false;
    Promise.allSettled([loadSaved('current'), loadSaved('other')]).then(([current, other]) => {
      if (isGone) return;
      if (current.status === 'fulfilled' && current.value)
        restore.current(current.value, other.status === 'fulfilled' ? other.value : null);
      if (current.status === 'rejected' || other.status === 'rejected')
        setStatus({ text: t('Desain terakhir tidak bisa dipulihkan dari browser ini.'), bad: true });
      setIsRestored(true);
    });
    return () => {
      isGone = true;
    };
  }, []);
  const savedAway = useRef<Content>(null);
  useEffect(() => {
    if (!isRestored) return;
    let isStale = false;
    const timer = setTimeout(async () => {
      const project = await snapshot(content);
      const other = savedAway.current === away ? undefined : await snapshot(away);
      if (isStale) return;
      // Private mode or full storage: the design then lasts until the page closes, and can be saved to a file.
      await saveOpen(project, other).then(
        () => {
          savedAway.current = away;
        },
        () => {},
      );
    }, 300);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [isRestored, snapshot, content, away]);

  const isPrinted = isPrintCut(settings);
  /** Tells one sheet from the next. A card is no sheet, so the marks of the last one are still known afterwards. */
  const sheetId = isSheetOfStickers
    ? `stickers ${stickers.key}`
    : page
      ? null
      : `design ${isPrinted} ${materialWidth} ${materialLength}`;
  const marks = useMemo(() => (hasPrintedMarks(settings) ? marksOn(settings) : []), [settings]);
  /** Where the blade was above the marks of the sheet that is in the machine now. */
  const [found, setFound] = useState<Point[]>([]);
  /** How that sheet lies, once it is known. */
  const [matrix, setMatrix] = useState<Matrix>();
  /** How it lay before another tool was put in. Still true if nobody moved it. */
  const [lastMatrix, setLastMatrix] = useState<Matrix>();
  /** The middle of the cross that was just cut, where the blade was. */
  const [cross, setCross] = useState<Point>();
  /** From the blade to what the marks are aimed at with: the dot of the laser, or the blade itself. */
  const aim: Point = (settings.laserOn && settings.laser) || [0, 0];
  const forgetMarks = () => {
    setFound([]);
    setMatrix(undefined);
  };
  const forgetSheet = () => {
    forgetMarks();
    setLastMatrix(undefined);
    setCross(undefined);
  };
  // The position of the head is counted anew.
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is the reason to start again.
  useEffect(forgetSheet, [machine.connected]);
  const lastSheet = useRef(sheetId);
  // biome-ignore lint/correctness/useExhaustiveDependencies: as above.
  useEffect(() => {
    if (sheetId === null || sheetId === lastSheet.current) return;
    lastSheet.current = sheetId;
    forgetSheet();
  }, [sheetId]);
  const { kind } = settings;
  const split = useLayers(design, isLayered, gap, fail);
  const arts = useArts(
    design,
    view === 'mockup',
    isLayered ? split.picture : undefined,
    kind === 'transferLight',
    fail,
  );
  const art = isBack ? arts.back : arts.front;
  /** How often each color was cut. Starts again when the layers are different ones. */
  const [cutLayers, setCutLayers] = useState<{
    of: unknown;
    copies: number;
    counts: Record<string, number>;
  }>();
  const counts =
    split.layers && cutLayers?.of === split.layers && cutLayers.copies === copies ? cutLayers.counts : {};
  const isCut = (o: DesignObject) => (counts[o.fill!] ?? 0) >= copies;
  const [layerColor, setLayerColor] = useState<string>();
  const layer =
    split.layers?.find((l) => l.fill === layerColor) ??
    split.layers?.find((l) => !isCut(l)) ??
    split.layers?.[0] ??
    null;
  /** What is cut already can be cut again, for example when something went wrong. */
  const leftOf = (o: DesignObject) => (isCut(o) ? copies : copies - (counts[o.fill!] ?? 0));
  const layerLeft = layer && leftOf(layer);
  const roomFor = useMemo(() => {
    const { length, ...room } = roomToPack(settings, machine.origin);
    return { ...room, length: settings.isSheet ? length : null };
  }, [settings, machine.origin]);
  const arranged = useMemo(
    () => (layer && layerLeft ? arrangeLayer(layer, layerLeft, roomFor) : null),
    [layer, layerLeft, roomFor],
  );
  const job = useMemo(() => {
    if (isLayered)
      return arranged
        ? buildJob(
            [arranged.item],
            toJobOptions(settings, { mirror, copies: arranged.copies }, machine.origin),
          )
        : null;
    const cut = objects.filter((o) => o.paths.length);
    return cut.some((o) => !o.printOnly && !o.hidden)
      ? buildJob(cut, toJobOptions(settings, { mirror, copies }, machine.origin, matrix))
      : null;
  }, [isLayered, arranged, objects, mirror, copies, settings, machine.origin, matrix]);
  /** All that is cut for the order, also what was cut already. */
  const materials = useMemo(() => {
    const kind = t(KINDS.find(([id]) => id === settings.kind)![1]);
    const used = isLayered
      ? (split.layers ?? []).map((l) => ({
          name: t(colorName(l.fill!)),
          fill: l.fill,
          mm: margin + arrangeLayer(l, copies, { ...roomFor, length: null }).length,
        }))
      : job
        ? [{ name: kind, mm: job.feedLength }]
        : [];
    return used.map((m) => ({ ...m, length: withUnit(m.mm, settings.displayUnit) }));
  }, [isLayered, split.layers, copies, roomFor, margin, job, settings.kind, settings.displayUnit]);
  /** The objects are changed in one tab, and what is cut of them is shown in the others. */
  const isShowingLayer = isLayered && tab !== 'object';
  const [isPrinting, setIsPrinting] = useState(false);
  /** One list of objects for each card. */
  /** Photos for the table that are not paired with anybody yet. */
  const [leftPhotos, setLeftPhotos] = useState<File[]>([]);
  const [cardPrint, setCardPrint] = useState<{ pages: DesignObject[][]; isTest: boolean } | null>(null);
  /** Also known when nothing is cut. */
  const places = useMemo<Point[]>(() => {
    const visible = active.filter((o) => o.paths.length);
    if (isLayered && !isShowingLayer) return [[0, 0]];
    if (job || !visible.length) return job?.places ?? [[0, 0]];
    return copyPlaces(visible, { copies, gap, margin }, materialWidth);
  }, [isLayered, isShowingLayer, job, active, copies, gap, margin, materialWidth]);
  /** What the last print was made of. Anything that is cut but not in there has no print below it. */
  const [printedFrom, setPrintedFrom] = useState<{ sheet: string; objects: DesignObject[] } | null>(null);
  const sheet = String([mirror, materialWidth, materialLength, margin, places]);
  const lacking =
    isPrinted && printedFrom && !isSheetOfStickers
      ? active.filter((o) => !printedFrom.objects.some((before) => looksSame(before, o)))
      : [];
  const isOutdated = isSheetOfStickers
    ? stickers.isOutdated
    : active.length > 0 &&
      ((isPrinted && printedFrom && printedFrom.sheet !== sheet) ||
        lacking.some((o) => printedFrom?.objects.some(({ id }) => id === o.id)));
  /** What is cut later is compared with it. Returns how to forget it again. */
  const notePrinted = () => {
    if (isSheetOfStickers) return stickers.notePrinted();
    setPrintedFrom({ sheet, objects: active });
    return () => setPrintedFrom(printedFrom);
  };
  const printed = active.filter(isPrintable);
  const isOnSheet = printed.every((o) => {
    const { x, y, w, h } = printBoxOf(o, mirror, margin);
    return places.every(
      ([dx, dy]) => Math.min(x, y) >= 0 && x + dx + w <= materialWidth && y + dy + h <= materialLength,
    );
  });
  const printProblem =
    isSheetOfStickers && stickers.problem
      ? stickers.problem
      : !printed.length
        ? t('Beri warna pada objek di tab Objek, atau tambahkan gambar.')
        : isPrinted && !job
          ? t('Semua objek hanya dicetak. Matikan pilihan di atas untuk mencetak tanpa tanda.')
          : !isOnSheet || (isPrinted && job?.problem)
            ? t('Desain belum muat di lembar ini.')
            : coversMark(printed, places, mirror, margin, settings.bleed, marks)
              ? t('Ada objek yang menutupi tanda cetak. Geser menjauh dari pojok lembar.')
              : undefined;

  const penProblem =
    isSheetOfStickers && stickers.problem
      ? stickers.problem
      : !job
        ? t('Belum ada garis yang akan dipotong.')
        : job.problem
          ? t('Desain belum muat di lembar ini.')
          : coversMark(active, places, mirror, margin, 0, marks)
            ? t('Ada objek yang menutupi tanda cetak. Geser menjauh dari pojok lembar.')
            : !machine.connected
              ? t('Hubungkan mesin dulu.')
              : machine.busy || machine.moving
                ? t('Tunggu mesin selesai.')
                : hasMarks && !matrix
                  ? lastMatrix
                    ? t('Catat tanda 1 dengan pulpen dulu.')
                    : t('Catat ketiga tanda dengan pulpen dulu.')
                  : undefined;

  const clamps = useMemo(() => clampsFor(settings, machine.origin), [settings, machine.origin]);
  /** The middle of the material, and its other edge with the same margin. */
  const snapLines = useMemo(() => {
    if (page) return cardSnapLines(page);
    const width = Math.min(materialWidth, reachOf(settings) - machine.origin[0]);
    return {
      x: { end: width - 2 * margin, center: width / 2 - margin },
      y: isSheet
        ? { end: materialLength - LOOSE_MM - 2 * margin, center: materialLength / 2 - margin }
        : null,
    };
  }, [page, settings, machine.origin, materialWidth, isSheet, materialLength, margin]);
  /** What is hidden lies where it was cut, so it can only be shown again or removed. */
  const isLocked = chosen.some((o) => o.hidden);
  /** How far the design on the screen is cut. */
  const live = useMemo(
    () => (machine.busy && run?.job ? cutUntil(run.job.paths, run.ratio) : null),
    [machine.busy, run?.job, run?.ratio],
  );
  const layerShown = useMemo(
    () => (arranged ? [withoutFrame(arranged.item, hasFrame)] : []),
    [arranged, hasFrame],
  );
  const shown = {
    job: isLayered && !isShowingLayer ? null : job,
    cutPaths: live?.done ?? null,
    places,
    mirror,
    objects: isShowingLayer ? layerShown : objects,
    chosen: isShowingLayer || isLocked || machine.busy ? [] : chosen,
    // A layer and a sticker have their place from the app.
    onSelect: isShowingLayer || isSheetOfStickers ? ignore : design.select,
    onMove: isShowingLayer || isSheetOfStickers ? ignore : design.move,
    onTurn: design.turn,
    onRotate: design.rotate,
    onResize: design.resizeCorner,
    margin: settings.margin,
    gap: settings.gap,
    snapLines,
    theme,
    origin: page ? ORIGIN : machine.origin,
    head: page
      ? null
      : live
        ? ([machine.origin[0] + live.at[0], machine.origin[1] + live.at[1]] as Point)
        : machine.connected
          ? machine.head
          : null,
  };
  const heldLength = heldLengthOf(settings);
  const ready = job && !job.problem && isShowingLayer === isLayered && (!isSheetOfStickers || isPrinted);
  const canCut = ready && machine.connected && !machine.busy && !machine.moving && (!isPrinted || matrix);
  const pacing = toPacing(settings);
  const unit = settings.displayUnit;
  const reach = reachOf(settings);
  const limits: Limits = {
    width: settings.materialWidth <= reach - machine.origin[0] ? 'material' : 'machine',
    length:
      settings.isSheet && machine.origin[1] + settings.materialLength <= MAX_FEED_MM ? 'material' : 'machine',
  };

  /** Width left for objects, from the margin to the end of the material or the reach of the head. */
  const room = Math.min(settings.materialWidth, reach - machine.origin[0]) - settings.margin;
  const addText = (words?: string) => {
    setTab('object');
    return design.addText(settings.gap, room, words).catch(fail);
  };

  const addPhotoFrame = () => {
    setTab('object');
    design.addPhotoFrame();
  };

  const duplicate = (from: DesignObject[]) => {
    if (!from.length) return;
    design.duplicate(from, settings.gap, room);
    setTab('object');
  };

  const isFromFront = !!page || view === 'machine' || settings.frontView;
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.altKey || machine.busy || tracing || editing) return;
    const key = e.key.toLowerCase();
    const target = e.target as Element;
    const isTyping = target.closest?.('textarea, input[type="text"], input[type="number"]');
    if (e.metaKey || e.ctrlKey) {
      if (key === 'z' && !e.shiftKey) undo();
      else if (key === 'z' || key === 'y') redo();
      // What is chosen is not on the screen.
      else if (isSheetOfStickers) return;
      else if (key === 'd') {
        if (!e.repeat) duplicate(chosen);
      } else if (key === 'g') {
        if (e.shiftKey) design.ungroup();
        else if (unitsOf(chosen).length > 1) design.group();
      } else if (key === 'a' && !isTyping) {
        design.select(active.map((o) => o.id));
      } else return;
      e.preventDefault();
      return;
    }
    // Where these keys already have a meaning, or seem to: after a jog button the arrows would be taken for the blade.
    if (
      target.closest?.('input, textarea, select, [role="tablist"], [role="dialog"], [role="menu"], .machine')
    )
      return;
    // The shirt shows the print, so that is what moves.
    if (view === 'mockup') {
      const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (!way) return;
      const mm = e.shiftKey ? 10 : 1;
      changeSide({ x: side.x + way[0]! * mm, y: side.y + way[1]! * mm });
      e.preventDefault();
      return;
    }
    if (!chosen.length) return;
    if (key === 'delete' || key === 'backspace') {
      if (!e.repeat) design.remove(chosen.map((o) => o.id));
    } else {
      if (isLocked) return;
      const way = { arrowleft: [1, 0], arrowright: [-1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[key];
      if (!way) return;
      // As seen on the screen. From the front, left and up are away from the start of the cut.
      const mm = (e.shiftKey ? 10 : 1) * (isFromFront ? 1 : -1);
      const least = card ? Number.NEGATIVE_INFINITY : 0;
      const place = (from: number, by: number) => Math.max(least, Math.round((from + by * mm) * 10) / 10);
      const { x, y } = extent(chosen);
      design.move(chosen, { across: place(x, way[0]!), along: place(y, way[1]!) });
    }
    e.preventDefault();
  }
  const latestOnKey = useRef(onKey);
  latestOnKey.current = onKey;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => latestOnKey.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  function showCard() {
    setLeftPhotos([]);
    setView('material');
    setTab('object');
    setIsBack(false);
  }
  async function replacePhoto(id: number, file: File) {
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (selected?.fromData && design.data.rows.length) {
        const photo = await shrinkPhoto(data);
        return design.changeRow((row) => ({ ...row, photo }), 'row photo');
      }
      await loadPhoto(data);
      design.changePhoto(id, { data, zoom: 1, x: 0.5, y: 0.5 }, file.name);
    } catch (e) {
      fail(e);
    }
  }
  async function openFile(file: File | undefined) {
    if (!file || machine.busy) return;
    try {
      if (file.name.toLowerCase().endsWith('.annasik')) {
        const project = readProject(await file.text());
        design.load(contentOf(project));
        if (project.card) showCard();
        // A card is not made of any material.
        else
          changeSettings({
            ...project.material,
            ...(project.layers.isOn && settings.kind !== 'polyflex' && changeKind(settings, 'polyflex')),
          });
        return say(t('Proyek dibuka. Klik Urungkan untuk kembali ke desain sebelumnya.'));
      }
      if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
        setTab('object');
        if (card) {
          await design.addPhoto(file.name, new Uint8Array(await file.arrayBuffer()));
          return say(t('Gambar ditambahkan ke kartu.'));
        }
        await design.addImage(file.name, new Uint8Array(await file.arrayBuffer()), settings.gap, room);
        return say(t('Gambar ditambahkan. Periksa garis potong dan ukurannya sebelum memotong.'));
      }
      const text = await file.text();
      const { paths, notes, view } = importSvg(text);
      if (!paths.length)
        throw new Error([t('Tidak ada garis vektor di SVG ini.'), ...notes.map(tKnown)].join(' '));
      const box = bounds(paths);
      if (box.w <= 0 && box.h <= 0) throw new Error(t('Desain kosong.'));
      const { art, isColorful } = await readArt(text, view);
      await loadArt(art);
      const svg = { art, lines: paths, cut: 'all' as const, distance: 0, isColored: isColorful || !!card };
      setTab('object');
      design.addSvg(file.name, { paths, notes }, svg, settings.gap, room);
      say(
        card ? t('Gambar ditambahkan ke kartu.') : t('SVG ditambahkan. Periksa ukurannya sebelum memotong.'),
      );
    } catch (e) {
      say(messageOf(e), true);
    }
  }

  async function addDrawing(file: string, drawing: Drawing, texts: TracedText[]) {
    setTracing(null);
    setTab('object');
    try {
      await design.addDrawing(file, drawing, texts, settings.gap, room);
      say(
        card
          ? t('Gambar ditambahkan ke kartu.')
          : t('Jiplakan ditambahkan. Periksa garis potong dan ukurannya sebelum memotong.'),
      );
    } catch (e) {
      fail(e);
    }
  }

  async function changeDrawing(id: number, drawing: Drawing, texts: TracedText[]) {
    setEditing(null);
    try {
      await design.changeDrawing(id, drawing, texts);
      say(t('Jiplakan diperbarui. Periksa garis potongnya sebelum memotong.'));
    } catch (e) {
      fail(e);
    }
  }

  /** `isFull` fills the sheet with copies. */
  function arrange(isFull: boolean) {
    const { length, ...room } = roomToPack(settings, machine.origin);
    if (design.pack({ ...room, ...(isFull && { fillLength: length }) }))
      say(
        isFull
          ? t('Lembar dipenuhi. Bagian yang lepas dari roller dibiarkan kosong.')
          : t('Susunan paling hemat dipakai.'),
      );
    else say(t('Tidak muat di bahan ini. Kecilkan objek atau jarak dari tepi bahan.'), true);
  }

  function placeSheet(found: Matrix) {
    setMatrix(found);
    // Only where the head waits, and where the sheet is drawn. The cut follows the marks.
    session.setOrigin([Math.max(0, found[4]), Math.max(0, found[5])]);
  }
  const lookAtBlade = aim[0] || aim[1] ? [t('Lihat ujung pisau, bukan titik merah.')] : [];
  /** How the sheet lay when that was last known. */
  const before: Matrix = lastMatrix ?? [1, 0, 0, 1, 0, 0];
  function recordMark() {
    const next: Point[] = [...found, [machine.head[0] + aim[0], machine.head[1] + aim[1]]];
    if (next.length < 3) {
      setFound(next);
      if (next.length === 1) {
        // The sheet is drawn where this mark says that it lies.
        const [x, y] = placeOn(before, marks[0]!);
        session.setOrigin([
          Math.max(0, before[4] + next[0]![0] - x),
          Math.max(0, before[5] + next[0]![1] - y),
        ]);
      }
      return say(
        t('Tanda {n} dicatat. Lanjut ke tanda {place}.', {
          n: next.length,
          place: t(MARK_PLACES[next.length]!),
        }),
      );
    }
    try {
      const { matrix, scale, degrees } = register(marks, next);
      setFound(next);
      placeSheet(matrix);
      // Three marks that are all off by as much fit together perfectly, so this is the only sign of it.
      const moved = lastMatrix ? dist(placeOn(lastMatrix, marks[0]!), next[0]!) : 0;
      say(
        [
          t('Letak cetakan ditemukan: ukuran {size}%, miring {tilt}°.', {
            size: format(scale * 100),
            tilt: format(Math.abs(degrees)),
          }),
          moved > MAX_TOOL_MM
            ? t(
                'Lembarnya bergeser {length} dari tempatnya tadi. Kalau lembar itu tidak dipindah, tandanya salah catat: klik Catat ulang.',
                { length: withUnit(moved, unit) },
              )
            : t('Cek dulu dengan Keliling desain.'),
          ...lookAtBlade,
        ].join(' '),
      );
    } catch (e) {
      if (!(e instanceof RegisterError)) throw e;
      forgetMarks();
      say(`${t(REGISTER_PROBLEMS[e.code])} ${t('Catat lagi dari tanda pertama.')}`, true);
    }
  }
  /** The one mark that was recorded is enough, because the sheet is still where it was. */
  function keepSheet() {
    if (!lastMatrix || !found[0]) return;
    try {
      const { matrix, moved } = sameSheet(lastMatrix, marks[0]!, found[0]);
      placeSheet(matrix);
      say(
        [
          t(
            'Letak lembar diketahui. Ujung alat ini berbeda {length} dari yang tadi, dan itu sudah diperhitungkan. Cek dulu dengan Keliling desain.',
            { length: withUnit(moved, unit) },
          ),
          ...lookAtBlade,
        ].join(' '),
      );
    } catch (e) {
      if (!(e instanceof RegisterError)) throw e;
      forgetMarks();
      say(
        t(
          'Tanda 1 tercatat {length} dari tempatnya. Klik Geser ke tanda 1, tepatkan ujungnya di tanda +, lalu catat lagi.',
          { length: withUnit(e.mm ?? 0, unit) },
        ),
        true,
      );
    }
  }
  /** Close to the next mark, as if the sheet lies as straight or tilted as before. The rest is up to the user. */
  function goToMark() {
    const [first, next] = [marks[0], marks[found.length]];
    if (!first || !next) return;
    const [x, y] = placeOn(before, next);
    // From the first mark on, that one tells where the sheet is.
    const from = placeOn(before, first);
    const [atX, atY] = found[0] ?? from;
    const to: Point = [x + atX - from[0] - aim[0], y + atY - from[1] - aim[1]];
    const at = toMachine(settings);
    if (to[0] < 0 || to[0] > at.areaWidth || to[1] < 0)
      return say(
        t(
          'Titik merah tidak sampai ke tanda ini. Matikan “Bidik tanda dengan titik merah” di tab Mesin, lalu bidik tanda ini dengan ujung pisau.',
        ),
        true,
      );
    session.jog(to, at);
  }

  async function connect() {
    const { link, baudRate, flowControl, serialSignal } = settings;
    setDetails(undefined);
    try {
      if (link === 'simulator') session.attach(openSimulator());
      else if (link === 'usb') {
        if (!navigator.usb)
          return say(
            t('Browser ini tidak mendukung WebUSB. Pakai Chrome atau Edge di komputer, atau Unduh .plt.'),
            true,
          );
        const usb = await requestUsbDevice().catch(() => null);
        if (!usb) return say(t('Tidak ada perangkat yang dipilih.'));
        const opened = await openUsbDevice(usb, { baudRate, serialSignal });
        device.current = usb;
        setDetails(opened.details);
        session.attach(opened);
      } else {
        if (!navigator.serial)
          return say(
            t('Browser ini tidak mendukung Web Serial. Pakai Chrome atau Edge di komputer, atau Unduh .plt.'),
            true,
          );
        const port = await navigator.serial.requestPort().catch(() => null);
        if (!port) return say(t('Tidak ada port yang dipilih.'));
        const opened = await openSerialPort(port, { baudRate, flowControl });
        device.current = port;
        session.attach(opened);
      }
      say(
        link === 'simulator'
          ? t('Simulasi aktif. Tidak ada yang dikirim ke mesin.')
          : t('Mesin terhubung. Pasang bahan bekas, lalu tes huruf F.'),
      );
    } catch (e) {
      const usb = e instanceof Error && typeof e.cause === 'string' ? e.cause : '';
      say(
        t('Mesin tidak bisa dibuka. Tutup software lain yang memakainya, lalu coba lagi. ({reason})', {
          reason: [messageOf(e), usb && t('Info USB: {details}', { details: usb })]
            .filter(Boolean)
            .join('. '),
        }),
        true,
      );
    }
  }

  async function disconnect() {
    device.current = null;
    await session.disconnect();
    say(t('Koneksi diputus.'));
  }

  /** `end` is where the blade is left, when that is not at the start of the cut. */
  async function send(
    title: string,
    commands: Command[],
    done: string,
    design: typeof cut = null,
    end?: Point,
  ) {
    const since = performance.now();
    const running = { ratio: 0, left: null, isSent: false, isStalled: false, took: 0 };
    setRun({ title, job: design && job, phase: 'running', ...running });
    setCut(null);
    say(t('Mengirim ke mesin.'));
    const result = await session.send(commands, pacing, liftBlade(toMachine(settings)), end);
    // Without its cable the machine was not stopped by the user.
    const isUnplugged = settings.link !== 'simulator' && device.current === null;
    if (result === 'sent' && pacing.enabled)
      changeRun({ phase: 'done', took: (performance.now() - since) / 1000 });
    else if (result === 'sent' || result === 'refused') setRun(null);
    else changeRun({ phase: result === 'failed' || isUnplugged ? 'failed' : 'cancelled' });
    if (result === 'sent') {
      say(done);
      setCut(design);
    }
    if (result === 'stopped' && device.current !== null)
      say(t('Pengiriman dihentikan. Reset mesin sebelum menghubungkan lagi.'));
    if (result === 'stopped' && settings.link === 'simulator')
      say(t('Simulasi dihentikan. Di mesin asli, Reset mesin sebelum menghubungkan lagi.'));
    return result;
  }
  /** The sheet stays as it is, with its marks. Another tool may come next, so the marks are recorded again. */
  function reuseSheet() {
    if (!cut) return;
    design.hide(cut.ids, cut.places, cut.ids);
    design.select([]);
    changeSettings({ hasMarks: true });
    setCut(null);
    forgetMarks();
    setLastMatrix(matrix);
    // Nothing that is still to come is on it. The copies are objects of their own now.
    setPrintedFrom({ sheet: String([mirror, materialWidth, materialLength, margin, [[0, 0]]]), objects: [] });
    say(t('Yang sudah dipotong disembunyikan. Tambahkan objek baru di tempat yang kosong.'));
  }
  /** Only this layer. The next one needs another material, so it waits for the user. */
  async function cutLayer() {
    if (!layer || !arranged || !split.layers || !canCut) return;
    const done = copies - leftOf(layer) + arranged.copies;
    const next = split.layers.find((l) => l !== layer && !isCut(l));
    const what =
      done < copies
        ? t('Semua data terkirim. Setelah mesin selesai, pasang lembar berikutnya untuk {n} sisanya.', {
            n: copies - done,
          })
        : next
          ? t('Semua data terkirim. Setelah mesin selesai, pilih lapisan {name} dan pasang polyflexnya.', {
              name: next.file,
            })
          : t('Semua data terkirim. Semua lapisan sudah dipotong.');
    setLayerColor(layer.fill);
    const result = await send(t('Sedang memotong lapisan {name}', { name: layer.file }), job.commands, what, {
      length: job.feedLength,
      ids: [],
      places,
    });
    if (result === 'sent')
      setCutLayers({ of: split.layers, copies, counts: { ...counts, [layer.fill!]: done } });
  }
  /** Only this sheet. The next one waits for the user. */
  async function cutSheet() {
    if (!canCut) return;
    const { at, sheets } = stickers;
    const isLast = at === sheets.length - 1;
    const title = t('Sedang memotong lembar {n}', { n: at + 1 });
    const done = isLast
      ? sent
      : t('Semua data terkirim. Setelah mesin selesai, buka lembar berikutnya, cetak, lalu catat tandanya.');
    const result = await send(title, job.commands, done, { length: job.feedLength, ids: [], places });
    // Nothing else is cut from this sheet.
    setCut(null);
    if (result === 'sent') stickers.noteCut();
  }
  function continueAfterCut() {
    if (!cut) return;
    const { length: cutLength } = cut;
    session.advanceOrigin(cutLength);
    setCut(null);
    if (!isSheet) return say(t('Awal potong dipindah ke belakang potongan tadi.'));
    const left = Math.max(10, materialLength - cutLength);
    changeSettings({ materialLength: left });
    say(
      t('Awal potong dipindah ke belakang potongan tadi. Sisa lembaran {length}.', {
        length: withUnit(left, unit),
      }),
    );
  }
  /** For shapes that are not part of the job, which the encoder may still refuse. */
  function sendShapes(title: string, shapes: Point[][], done: string, penUp = false, from = machine.origin) {
    const options: EncodeOptions = { ...toJobOptions(settings, design, from), penUp, direct: !!matrix };
    try {
      return send(title, encode(shapes, options), done, null, from);
    } catch (e) {
      if (!(e instanceof EncodeError)) throw e;
      say(explainProblem(e, unit, limits), true);
    }
  }
  /** Where the blade is and not at the start of the cut, which is where the sheet is drawn. */
  async function cutCross() {
    const { head } = machine;
    setCross(undefined);
    if (Math.min(...head) < MARK_ARM_MM)
      return say(t('Geser pisau minimal 1 cm ke kiri dan ke atas dulu, supaya tanda + muat.'), true);
    const result = await sendShapes(
      t('Sedang memotong tanda +'),
      penDrawing([[0, 0]], [], []),
      t(
        'Tanda + dipotong di posisi pisau. Untuk mengukur laser, geser titik merahnya ke tengah tanda itu, lalu klik Simpan letak laser.',
      ),
      false,
      head,
    );
    if (result === 'sent') setCross(head);
  }
  function saveLaser() {
    const laser = cross && laserOffset(cross, machine.head);
    if (!laser)
      return say(t('Terlalu jauh dari tanda + tadi. Tepatkan titik merahnya di tanda itu dulu.'), true);
    changeSettings({ laser, laserOn: true });
    setCross(undefined);
    say(t('Letak laser disimpan. Sekarang tanda + bisa dibidik dengan titik merah.'));
  }
  const sent = t('Semua data terkirim. Tunggu mesin selesai memotong.');
  const sendTest = (shapes: Path[]) =>
    sendShapes(
      t('Sedang memotong tes'),
      bladePaths(shapes, toJobOptions(settings, design, machine.origin)),
      sent,
    );

  function printSheet() {
    // With marks it can be cut later.
    if (marks.length) notePrinted();
    // It is in the printer now, not in the machine.
    if (isPrinted) forgetSheet();
    setIsPrinting(true);
  }
  /** Does what the printer would do, with a pen in place of the blade. */
  async function drawSheet() {
    if (!job || penProblem) return;
    try {
      const art = await Promise.all(
        active.map(async (o) => placePaths(o, o.paths.length ? await artOf(o) : [], mirror)),
      );
      const onSheet = places.flatMap(([dx, dy]) =>
        applyMatrix(art.flat(), [1, 0, 0, 1, margin + dx, margin + dy]),
      );
      const options = toJobOptions(settings, { mirror, copies }, machine.origin, matrix);
      const commands = encodeDrawing(hasMarks ? [] : marks, onSheet, job.paths, options);
      // The sheet may be taken out, and the blade never sits exactly where the pen was.
      forgetMarks();
      setLastMatrix(matrix ?? [1, 0, 0, 1, ...machine.origin]);
      const forget = notePrinted();
      const result = await send(
        t('Sedang menggambar dengan pulpen'),
        commands,
        t(
          'Semua data terkirim. Tunggu pulpen selesai, ganti pulpen dengan pisau, lalu klik Geser ke tanda 1.',
        ),
      );
      // Only half of it is on the sheet.
      if (result !== 'sent') forget();
    } catch (e) {
      if (e instanceof EncodeError) say(explainProblem(e, unit, limits), true);
      else fail(e);
    }
  }

  function download(
    content: BlobPart,
    type: string,
    extension: string,
    object = design.objects[0],
    part = '',
  ) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const name = `${(object ? nameOf(object) : t('desain'))
      .replace(/\.(svg|png|jpe?g|webp|gif|bmp)$/i, '')
      .replace(/[^\p{L}\p{N} _-]/gu, '')} ${part}`.trim();
    Object.assign(document.createElement('a'), {
      href: url,
      download: `${name || t('desain')}.${extension}`,
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function save() {
    try {
      download(writeProject(await snapshot(content)), 'application/json', 'annasik');
      say(t('Proyek disimpan ke folder unduhan.'));
    } catch (e) {
      fail(e);
    }
  }

  function newCard() {
    design.newCard();
    showCard();
    say(t('Kartu baru. Tambah gambar, teks, atau bentuk. Ukurannya ada di tab Cetak.'));
  }
  const unseen = active.filter((o) => (o.onBack === true) === isBack && isUnpainted(o));
  function saveFilm(made: Blob | Error) {
    const isCancelled = filming?.signal.aborted;
    setFilming(null);
    if (isCancelled) return say(t('Video dibatalkan.'));
    if (made instanceof Error) return fail(made);
    download(made, made.type, 'mp4', objects[0], t('kaos'));
    say(t('Video kaos disimpan ke folder unduhan.'));
  }
  function saveMockup() {
    if (!shirtCanvas.current) return;
    download(
      jpgOf(shirtCanvas.current) as BlobPart,
      'image/jpeg',
      'jpg',
      objects[0],
      isBack ? t('belakang kaos') : t('kaos'),
    );
    say(t('Gambar kaos disimpan ke folder unduhan.'));
  }

  // The layers are cut from other material than what is hidden.
  const used = isLayered ? [] : objects.filter((o) => o.hidden && o.paths.length).map(footprint);
  // It is cut last, so it is the last line of the job.
  const weedLine = settings.weedBox && job ? bounds(job.paths.slice(-1)) : null;
  const isWeedBoxOverUsed =
    weedLine !== null && used.some((u) => runsOver(weedLine, { ...u, x: u.x + margin, y: u.y + margin }));
  const covering = active.filter((o) => {
    const box = footprint(o);
    return (
      o.paths.length > 0 &&
      places.some(([dx, dy]) => used.some((u) => overlaps({ ...box, x: box.x + dx, y: box.y + dy }, u)))
    );
  });
  const notes = active.flatMap((o) =>
    o.notes.map((note) => ({
      key: `${o.id} ${note}`,
      text: objects.length > 1 ? `${nameOf(o)}: ${tKnown(note)}` : tKnown(note),
    })),
  );
  const named = (some: DesignObject[]) =>
    some.length > 1 ? t('{n} objek', { n: some.length }) : nameOf(some[0]!);
  const printOnly = active.filter((o) => o.printOnly);
  const unpainted = active.filter((o) => !o.printOnly && o.paths.length > 0 && isUnpainted(o));
  const seconds = job ? ((job.cutLength + job.travelLength) / pacing.speed) * SLOWDOWN : 0;

  return (
    <div className="app">
      <TopBar
        onUpdate={
          hasUpdate
            ? () => say(t('Versi baru siap. Tutup semua jendela Annasik Studio, lalu buka lagi.'))
            : undefined
        }
        view={card ? 'card' : view}
        onView={changeView}
        isEmpty={!all.length && !card}
        busy={machine.busy}
        connected={machine.connected}
        isSimulator={settings.link === 'simulator'}
        isDark={isDark}
        onNew={() => {
          design.clear();
          changeSettings({ hasMarks: false });
          say(t('Desain dikosongkan. Klik Urungkan untuk mengembalikannya.'));
        }}
        onNewCard={newCard}
        cardSide={page && { hasBack: page.hasBack, isBack, onSide: setIsBack }}
        onOpen={() => projectInput.current?.click()}
        onSave={save}
        onUndo={design.canUndo && !machine.busy ? undo : undefined}
        onRedo={design.canRedo && !machine.busy ? redo : undefined}
        onTheme={() => changeSettings({ theme: isDark ? 'light' : 'dark' })}
        onConnect={machine.connected ? disconnect : connect}
      />
      <input
        ref={projectInput}
        data-testid="project-file"
        type="file"
        accept=".annasik"
        hidden
        onChange={(e) => {
          openFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInput}
        data-testid="file"
        type="file"
        accept=".svg,.png,.jpg,.jpeg,.webp"
        hidden
        onChange={(e) => {
          openFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <input
        ref={traceInput}
        data-testid="trace-file"
        type="file"
        accept=".png,.jpg,.jpeg,.webp"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) setTracing({ file: file.name, data: new Uint8Array(await file.arrayBuffer()) });
        }}
      />
      {tracing && (
        <TraceRoom
          data={tracing.data}
          unit={unit}
          onCancel={() => setTracing(null)}
          fonts={design.fonts}
          addFonts={design.addFonts}
          onDone={(...done) => addDrawing(tracing.file, ...done)}
          onError={fail}
        />
      )}
      {editing && (
        <EditRoom
          drawing={editing.drawing}
          onCancel={() => setEditing(null)}
          fonts={design.fonts}
          addFonts={design.addFonts}
          onDone={(...done) => changeDrawing(editing.id, ...done)}
        />
      )}

      <ObjectList
        design={design}
        unit={unit}
        onUnit={(displayUnit) => changeSettings({ displayUnit })}
        language={uiLanguage}
        onLanguage={(uiLanguage) => {
          changeSettings({ uiLanguage });
          setLanguage(uiLanguage);
          say(t('Bahasa diganti.'));
        }}
        busy={machine.busy}
        onAddImage={() => fileInput.current?.click()}
        onTrace={() => traceInput.current?.click()}
        onAddText={() => addText()}
        onAddQr={() => {
          setTab('object');
          const { columns } = design;
          design.addQr(columns.length ? `{${columns[1] ?? columns[0]}}` : t('Isi QR'));
        }}
        onAddPhotoFrame={addPhotoFrame}
        onAddShape={(kind, radius) => {
          setTab('object');
          design.addShape(kind, radius, settings.gap, room);
        }}
        onDuplicate={duplicate}
        onHide={(id) => {
          design.hide(
            [id],
            isLayered ? [[0, 0]] : places,
            active.map((o) => o.id),
          );
          // It leaves room on a sheet that was printed or drawn already.
          if (isPrinted && printedFrom && !card) changeSettings({ hasMarks: true });
        }}
        onSelect={(ids) => {
          design.select(ids);
          setTab('object');
        }}
      />

      <main
        data-dragging={dragging}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          openFile(e.dataTransfer.files[0]);
        }}
      >
        <div className="stage" data-view={view}>
          {/* What is on the screen is what is being cut, so it must not change meanwhile. */}
          <div key={uiLanguage} className="picture" inert={machine.busy}>
            {view === 'mockup' ? (
              is3d && !side.photo ? (
                <Suspense fallback={null}>
                  <ShirtTurner
                    design={design}
                    arts={arts}
                    isBack={isBack}
                    onSide={setIsBack}
                    hasWindow={hasWindow}
                    isOversize={settings.isOversize}
                    filming={filming}
                    onFilm={saveFilm}
                    canvas={shirtCanvas}
                    onError={(e) => {
                      setIs3d(false);
                      fail(e);
                    }}
                  />
                </Suspense>
              ) : (
                <MockupView
                  // The other side is another picture, with its own lines.
                  key={String(isBack)}
                  side={side}
                  isBack={isBack}
                  isOversize={settings.isOversize}
                  onChange={changeSide}
                  art={art}
                  isMeasuring={isMeasuring}
                  canvas={shirtCanvas}
                  onError={fail}
                />
              )
            ) : view === 'machine' ? (
              <Suspense fallback={null}>
                <MachineView
                  {...shown}
                  originRuler={originOnRuler(settings)}
                  materialWidth={settings.materialWidth}
                  materialLength={settings.isSheet ? settings.materialLength : null}
                  clamps={clamps}
                />
              </Suspense>
            ) : (
              <Preview
                // A card is enlarged by itself, not the sheet with it.
                key={String(!!page)}
                {...shown}
                unit={unit}
                reach={reach}
                materialWidth={settings.materialWidth}
                materialLength={settings.isSheet ? settings.materialLength : null}
                frontView={isFromFront}
                mirror={mirror}
                marks={marks}
                card={page}
                {...(page && {
                  isEdgeOpen: true,
                  reach: pageOf(page).w,
                  materialWidth: pageOf(page).w,
                  materialLength: pageOf(page).h,
                })}
              />
            )}
          </div>
          {page && <CardPager design={design} />}
          {!objects.length && view === 'material' && !card && (
            <div className="empty">
              <ImageDown size={40} strokeWidth={1.5} aria-hidden="true" />
              <p>{t('Jatuhkan SVG, PNG, atau JPG di sini')}</p>
              <div className="pair">
                <button type="button" className="strong" onClick={() => fileInput.current?.click()}>
                  {t('Pilih file')}
                </button>
                <button type="button" onClick={() => addText()}>
                  {t('Mulai dari teks')}
                </button>
              </div>
              <button type="button" className="quiet" onClick={newCard}>
                <IdCard size={17} aria-hidden="true" />
                {t('Buat kartu')}
              </button>
            </div>
          )}
          <p role="status" data-bad={status.bad}>
            {status.bad ? (
              <TriangleAlert size={17} aria-hidden="true" />
            ) : (
              <InfoIcon size={17} aria-hidden="true" />
            )}
            <span>{status.text}</span>
          </p>
        </div>
        {run && (
          <ProcessPanel
            run={run}
            onCancel={() => {
              changeRun({ phase: 'stopping' });
              session.stop();
            }}
            onReconnect={() => {
              setRun(null);
              connect();
            }}
            onClose={() => setRun(null)}
          />
        )}
        {machine.connected && !machine.busy && !page && (
          <MachinePanel
            unit={unit}
            state={machine}
            details={details}
            step={settings.jogStep}
            frontView={settings.frontView}
            onStep={(jogStep) => changeSettings({ jogStep })}
            onJog={(to) => session.jog(to, toMachine(settings))}
            onSetOrigin={() => {
              session.setOrigin();
              setCut(null);
              say(t('Awal potong diset ke posisi pisau sekarang.'));
            }}
            onResync={() => {
              session.resync();
              setCut(null);
              forgetSheet();
              say(t('Posisi di app disamakan dengan Origin mesin.'));
            }}
            onTest={() => sendTest([testShape()])}
            onTestBox={() => sendTest(testBox())}
          />
        )}
      </main>

      <aside>
        <Tabs.Root
          className="tabs"
          inert={machine.busy || !!filming}
          value={tab}
          onValueChange={(value) => setTab(value as Tab)}
        >
          <Tabs.List className="tablist" aria-label={t('Setelan')}>
            {tabs.map(([id, name, Icon]) => (
              <Tabs.Trigger key={id} value={id}>
                <Icon size={16} aria-hidden="true" />
                {t(name)}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <Tabs.Content key={tab} className="settings" value={tab} tabIndex={-1}>
            {tab === 'shirt' && (
              <MockupPanel
                design={design}
                side={side}
                onChange={changeSide}
                isBack={isBack}
                onSide={setIsBack}
                art={art}
                isClear={kind === 'transferLight'}
                unit={unit}
                is3d={is3d}
                on3d={setIs3d}
                isOversize={settings.isOversize}
                onOversize={(isOversize) => changeSettings({ isOversize })}
                hasWindow={hasWindow}
                onWindow={setHasWindow}
                isMeasuring={isMeasuring}
                onMeasure={setIsMeasuring}
                unpainted={unseen.length ? named(unseen) : undefined}
                onError={fail}
              />
            )}
            {tab === 'object' && isLocked && (
              <section>
                <p className="hint">
                  {t(
                    'Objek ini disembunyikan, jadi tidak dicetak, tidak dipotong, dan tidak bisa diubah. Klik ikon mata di daftar objek untuk menampilkannya lagi.',
                  )}
                </p>
              </section>
            )}
            {tab === 'object' && !isLocked && selected?.image && (
              <ImagePanel
                key={selected.id}
                id={selected.id}
                spec={selected.image}
                onSaveSvg={() => {
                  if (!selected.paths.length) return say(t('Belum ada garis potong untuk disimpan.'), true);
                  download(
                    toSvg(selected.paths, selected.width / selected.box.w),
                    'image/svg+xml',
                    'svg',
                    selected,
                  );
                  say(t('Garis potong gambar ini disimpan sebagai SVG.'));
                }}
                onTrace={() => setTracing({ file: selected.file, data: selected.image!.data })}
                design={design}
                unit={unit}
              />
            )}
            {tab === 'object' && !isLocked && (selected?.photo || selected?.fromData) && (
              <PhotoPanel
                key={selected.id}
                object={selected}
                design={design}
                onReplace={(file) => replacePhoto(selected.id, file)}
              />
            )}
            {tab === 'print' && card && (
              <CardPanel
                card={card}
                onCard={design.changeCard}
                settings={settings}
                onSettings={changeSettings}
                onTest={() => setCardPrint({ pages: [[]], isTest: true })}
              >
                <StickerPanel
                  design={design}
                  stickers={stickers}
                  onSettings={changeSettings}
                  onCard={(row) => {
                    design.setRow(row);
                    setTab('object');
                  }}
                  problem={printProblem}
                  onPrint={printSheet}
                  penProblem={penProblem}
                  onDraw={drawSheet}
                />
              </CardPanel>
            )}
            {tab === 'data' && (
              <DataPanel
                design={design}
                onSay={say}
                onError={fail}
                onAddText={addText}
                onAddPhotoFrame={addPhotoFrame}
                left={leftPhotos}
                onLeft={setLeftPhotos}
              />
            )}
            {tab === 'object' && !isLocked && selected?.qr && (
              <QrPanel key={selected.id} id={selected.id} text={selected.qr.text} design={design} />
            )}
            {tab === 'object' && !isLocked && selected?.svg && !card && (
              <SvgPanel
                key={selected.id}
                id={selected.id}
                spec={selected.svg}
                scale={scaleOf(selected)}
                unit={unit}
                design={design}
              />
            )}
            {tab === 'object' && !isLocked && selected?.drawing && (
              <DrawingPanel
                onEdit={() => setEditing({ id: selected.id, drawing: selected.drawing! })}
                onSaveSvg={() => {
                  const { shapes, width: w, height: h } = selected.drawing!;
                  const svg = shapesToSvg(shapes, { w, h }, scaleOf(selected));
                  download(svg, 'image/svg+xml', 'svg', selected);
                  say(t('Jiplakan ini disimpan sebagai SVG.'));
                }}
              />
            )}
            {tab === 'object' && !isLocked && selected?.text && (
              <TextPanel key={selected.id} object={selected} unit={unit} design={design} onError={fail} />
            )}
            {tab === 'object' && !isLocked && !card && chosen.some((o) => o.text) && (
              <NameList
                key={`names ${names.key}`}
                texts={chosen.filter((o) => o.text)}
                list={names.list}
                onList={(list) => setNames({ ...names, list })}
                onMake={async (rows) => {
                  try {
                    await design.makeForAll(chosen, rows, settings.gap, room);
                    setNames({ ...names, key: names.key + 1 });
                    say(
                      t('Dibuat untuk {n} orang. Klik Urungkan kalau ada yang mau diubah.', {
                        n: rows.length,
                      }),
                    );
                  } catch (e) {
                    fail(e);
                  }
                }}
              />
            )}
            {tab !== 'shirt' && tab !== 'data' && tab !== 'print' && !(tab === 'object' && isLocked) && (
              <Inspector
                tab={tab}
                isFromFront={isFromFront}
                within={card ? safeOf(card) : { x: 0, y: 0, w: snapLines.x.end, h: snapLines.y?.end ?? null }}
                settings={settings}
                onSettings={changeSettings}
                design={design}
                connected={machine.connected}
                clamps={clamps}
                isLayered={isLayered}
                onArrange={arrange}
                laser={
                  <LaserPanel
                    settings={settings}
                    onSettings={changeSettings}
                    canCut={machine.connected && !machine.busy && !machine.moving}
                    onCut={cutCross}
                    isCut={!!cross}
                    canSave={!!cross && !machine.moving && dist(cross, machine.head) > 0}
                    onSave={saveLaser}
                  />
                }
              >
                {settings.kind === 'polyflex' && (
                  <LayerPanel
                    design={design}
                    onSplit={(isOn) => {
                      design.changeLayers({ isOn });
                      if (isOn) changeSettings({ printCut: false });
                    }}
                    result={split}
                    chosen={layer?.fill ?? layerColor}
                    onChoose={setLayerColor}
                    describe={(l) => {
                      const cut = counts[l.fill!] ?? 0;
                      const { length } = arrangeLayer(l, leftOf(l), { ...roomFor, length: null });
                      return [
                        t('{n} buah, bahan {length}', {
                          n: leftOf(l),
                          length: withUnit(margin + length, unit),
                        }),
                        cut >= copies
                          ? t('sudah dipotong')
                          : cut > 0 && t('{n} dari {all} sudah dipotong', { n: cut, all: copies }),
                      ]
                        .filter(Boolean)
                        .join(', ');
                    }}
                    unpainted={unpainted.length ? named(unpainted) : undefined}
                  />
                )}
              </Inspector>
            )}
            {tab === 'material' && !isLayered && (
              <PrintCut
                settings={settings}
                onSettings={changeSettings}
                problem={printProblem}
                hasColor={printed.some((o) => !o.image)}
                penProblem={penProblem}
                onDraw={drawSheet}
                onPrint={printSheet}
              />
            )}
            {tab === 'material' && (
              <CostPanel
                settings={settings}
                onSettings={changeSettings}
                materials={materials}
                copies={copies}
                pieces={pieces}
                onPieces={design.setPieces}
              />
            )}
          </Tabs.Content>
        </Tabs.Root>
        {/* Nothing is cut from here, because this picture does not show what would be cut. */}
        {view === 'mockup' && (
          <footer>
            {filming ? (
              <button type="button" className="wide" onClick={() => filming.abort()}>
                <X size={18} aria-hidden="true" />
                {t('Batalkan video')}
              </button>
            ) : (
              <>
                {is3d && !side.photo && (
                  <button
                    type="button"
                    className="wide"
                    onClick={() => {
                      setFilming(new AbortController());
                      say(t('Membuat video kaos berputar…'));
                    }}
                  >
                    <Video size={18} aria-hidden="true" />
                    {t('Simpan video berputar')}
                  </button>
                )}
                <button type="button" className="strong" onClick={saveMockup}>
                  <ImageDown size={18} aria-hidden="true" />
                  {t('Simpan gambar kaos')}
                </button>
              </>
            )}
          </footer>
        )}
        {page && (
          <CardFooter
            design={design}
            isBack={isBack}
            onSheet={stored.cardSticker ? () => setTab('print') : undefined}
            onPrint={(pages) => setCardPrint({ pages, isTest: false })}
            onSay={say}
            onError={fail}
          />
        )}
        <footer hidden={view === 'mockup' || !!page}>
          {job && (
            <dl className="stats">
              <div>
                <dt>{t('Bahan terpakai')}</dt>
                <dd>{withUnit(job.feedLength, unit)}</dd>
              </div>
              {settings.isSheet && !job.problem && (
                <div>
                  <dt>{t('Sisa yang masih terjepit')}</dt>
                  <dd>{withUnit(Math.max(0, heldLength - job.feedLength), unit)}</dd>
                </div>
              )}
              <div>
                <dt>{t('Garis potong')}</dt>
                <dd>{format(job.cutLength / 1000, 2)} m</dd>
              </div>
              <div>
                <dt>{t('Perkiraan waktu')}</dt>
                <dd>{formatDuration(seconds)}</dd>
              </div>
            </dl>
          )}
          {job?.problem && <p className="problem">{explainProblem(job.problem, unit, limits)}</p>}
          {settings.isSheet && job && !job.problem && job.feedLength > heldLength && (
            <p className="note">
              {t(
                'Desain masuk ke {length} terakhir lembaran. Di sana bahan sudah lepas dari roller dan bisa bergeser. Geser desain ke depan, atau tempel bahan di alas yang lebih panjang.',
                { length: withUnit(LOOSE_MM, unit) },
              )}
            </p>
          )}
          {isLayered && !isShowingLayer && (
            <div className="note">
              <p>{t('Yang dipotong adalah lapisan warnanya, satu per satu.')}</p>
              <button type="button" onClick={() => setTab('material')}>
                {t('Buka lapisan warna')}
              </button>
            </div>
          )}
          {isShowingLayer && layer && arranged && (
            <p className="note">
              <span className="swatch" style={{ background: layer.fill }} />
              {t('Pasang polyflex untuk lapisan {name}. Hanya lapisan ini yang dipotong.', {
                name: layer.file,
              })}{' '}
              {layerLeft! > arranged.copies &&
                t('Muat {n} di lembar ini. {left} sisanya di lembar berikutnya.', {
                  n: arranged.copies,
                  left: layerLeft! - arranged.copies,
                })}
            </p>
          )}
          {/* Transfer paper can also be only printed, and cut with scissors. */}
          {(job || (isTransfer(kind) && printed.length > 0)) &&
            needsMirror(kind) !== mirror &&
            (needsMirror(kind) || isTransfer(kind) ? (
              <div className="problem">
                <p>
                  {kind === 'polyflex'
                    ? t('Polyflex dipotong dari sisi belakang, jadi desainnya harus dicerminkan.')
                    : mirror
                      ? t(
                          'Kertas ini ditempel dengan gambar menghadap ke atas, jadi desainnya tidak boleh dicerminkan.',
                        )
                      : t(
                          'Kertas ini ditempel dengan gambar menghadap ke bawah, jadi desainnya harus dicerminkan.',
                        )}
                </p>
                <button type="button" onClick={design.toggleMirror}>
                  {mirror ? t('Jangan cerminkan') : t('Cerminkan desain')}
                </button>
              </div>
            ) : (
              <p className="note">{t('Desain sedang dicerminkan, padahal bahannya bukan polyflex.')}</p>
            ))}
          {notes.map(({ key, text }) => (
            <p key={key} className="note">
              {text}
            </p>
          ))}
          {(
            [
              [printOnly.filter(isPrintable), '{name} hanya dicetak, jadi tidak ikut dipotong.'],
              [
                printOnly.filter((o) => o.paths.length && !isPrintable(o)),
                '{name} belum diberi warna, jadi tidak dicetak dan tidak dipotong.',
              ],
            ] as const
          ).map(
            ([which, what]) =>
              which.length > 0 && (
                <p key={what} className="note">
                  {t(what, { name: named(which) })}
                </p>
              ),
          )}
          {covering.length > 0 && (
            <p className="note">
              {t(
                '{name} menimpa objek yang disembunyikan. Kalau tempat itu sudah dipotong, geser atau klik Susun hemat.',
                {
                  name: named(covering),
                },
              )}
            </p>
          )}
          {isWeedBoxOverUsed && (
            <p className="note">
              {t(
                'Kotak weeding melewati objek yang disembunyikan. Kalau tempat itu sudah dipotong, matikan Kotak weeding di tab Bahan.',
              )}
            </p>
          )}
          {isOutdated ? (
            <p className="problem">
              {t('Desain berubah sejak terakhir dicetak. Cetak ulang, atau urungkan perubahannya.')}
            </p>
          ) : (
            lacking.length > 0 && (
              <p className="note">
                {[
                  t('{name} belum ada di lembar ini. Cetak atau gambar dulu di tab Bahan, baru dipotong.', {
                    name: named(lacking),
                  }),
                  active.length > lacking.length &&
                    t('Kalau yang lama sudah dipotong, sembunyikan dengan ikon mata.'),
                  penProblem && t('Sebelum bisa digambar dengan pulpen: {problem}', { problem: penProblem }),
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            )
          )}
          {isPrinted && machine.connected && !machine.busy && (
            <div className="note marks">
              {matrix ? (
                <p>{t('Letak cetakan sudah diketahui.')}</p>
              ) : lastMatrix && found.length === 1 ? (
                <p>
                  <Rich
                    text={t(
                      'Tanda 1 dicatat. Kalau lembarnya tidak dipindah, itu sudah cukup. Kalau sempat dilepas, lanjut ke tanda silang **{place}**.',
                      { place: t(MARK_PLACES[1]) },
                    )}
                  />
                </p>
              ) : (
                <p>
                  <Rich
                    text={t(
                      aim[0] || aim[1]
                        ? 'Tanda {n} dari 3: geser sampai titik merah tepat di tengah tanda silang **{place}**, lalu catat.'
                        : 'Tanda {n} dari 3: geser pisau tepat di atas tanda silang **{place}**, lalu catat.',
                      { n: found.length + 1, place: t(MARK_PLACES[found.length] ?? MARK_PLACES[0]) },
                    )}
                  />
                </p>
              )}
              <div className="pair">
                {!matrix && lastMatrix && found.length === 1 && (
                  <button type="button" className="strong" disabled={machine.moving} onClick={keepSheet}>
                    {t('Lembar tidak dipindah')}
                  </button>
                )}
                {!matrix && (found.length > 0 || lastMatrix) && (
                  <button type="button" disabled={machine.moving} onClick={goToMark}>
                    {t('Geser ke tanda {n}', { n: found.length + 1 })}
                  </button>
                )}
                {!matrix && (
                  <button type="button" disabled={machine.moving} onClick={recordMark}>
                    {t('Catat tanda {n}', { n: found.length + 1 })}
                  </button>
                )}
                {found.length > 0 && (!matrix || lastMatrix) && (
                  <button type="button" onClick={forgetMarks}>
                    {t('Catat ulang')}
                  </button>
                )}
                {(matrix || (lastMatrix && !found.length)) && (
                  <button type="button" onClick={forgetSheet}>
                    {matrix ? t('Lembar baru') : t('Lembar dilepas')}
                  </button>
                )}
              </div>
            </div>
          )}
          <button
            type="button"
            className="cut"
            disabled={!canCut}
            onClick={() =>
              isLayered
                ? cutLayer()
                : isSheetOfStickers
                  ? cutSheet()
                  : canCut &&
                    send(t('Sedang memotong'), job.commands, sent, {
                      length: job.feedLength,
                      ids: active.map((o) => o.id),
                      places,
                    })
            }
          >
            <Scissors size={19} aria-hidden="true" />
            {t('Potong sekarang')}
          </button>
          {isSheetOfStickers &&
            stickers.sheets[stickers.at]?.isCut &&
            stickers.at < stickers.sheets.length - 1 && (
              <button
                type="button"
                disabled={machine.busy}
                onClick={() => {
                  stickers.setSheet(stickers.at + 1);
                  setTab('print');
                }}
              >
                {t('Buka lembar {n}', { n: stickers.at + 2 })}
              </button>
            )}
          {machine.connected && cut && !isSheetOfStickers && (
            <button
              type="button"
              disabled={machine.moving}
              onClick={isPrinted ? reuseSheet : continueAfterCut}
            >
              {isPrinted ? t('Pakai sisa lembar ini') : t('Lanjut di sisa bahan')}
            </button>
          )}
          <div className="pair">
            <button
              type="button"
              disabled={!canCut}
              onClick={() =>
                job &&
                sendShapes(
                  t('Sedang mengelilingi desain'),
                  [job.frame],
                  t('Pisau mengelilingi batas desain, lalu kembali ke awal potong.'),
                  true,
                )
              }
            >
              {t('Keliling desain')}
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() =>
                ready &&
                download(
                  toPlt(job.commands),
                  'application/octet-stream',
                  'plt',
                  design.objects[0],
                  isSheetOfStickers ? t('lembar {n}', { n: stickers.at + 1 }) : layer?.file,
                )
              }
            >
              {t('Unduh .plt')}
            </button>
          </div>
        </footer>
      </aside>
      {cardPrint && card && (
        <PrintSheet
          pages={cardPrint.pages}
          places={[ORIGIN]}
          bleed={0}
          mirror={false}
          margin={0}
          width={pageOf(card).w}
          length={pageOf(card).h}
          marks={[]}
          paper={paperOf(card, paperPlaceOf(settings))}
          onDone={() => {
            setCardPrint(null);
            if (cardPrint.pages.length > 1) say(t('Dialog cetak ditutup.'));
          }}
        >
          {cardPrint.isTest && <CardTest card={card} />}
        </PrintSheet>
      )}
      {isPrinting && !page && (
        <PrintSheet
          pages={[active]}
          places={places}
          bleed={settings.bleed}
          mirror={mirror}
          margin={margin}
          width={materialWidth}
          length={materialLength}
          marks={isPrinted && hasMarks ? [] : marks}
          onDone={() => setIsPrinting(false)}
        />
      )}
    </div>
  );
}
