import { footprint, type Point, shapePaths } from '@jinka/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCardChoice } from './CardChoice';
import { CARD_BLEED_MM, type Card, pageOf } from './card';
import { isPrintable, paint } from './colors';
import { t } from './i18n';
import { hasSame, useSame } from './layers';
import { drawPicture } from './pictures';
import { canPrintCut, type Settings } from './settings';
import { forStickers, inSheets, outlineOf, placesOnSheet, type Sticker, stickerObjects } from './stickers';
import type { Design, DesignObject, Face } from './useDesign';

/** 300 dpi. Only the screen shows these pixels: what is printed stays sharp. */
const PIXELS_PER_MM = 12;

/** One card as it is on the screen, with its bleed. Everything on it has to be loaded. */
function drawCard(objects: DesignObject[], card: Card): HTMLCanvasElement {
  const { w, h } = pageOf(card);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.ceil(w * PIXELS_PER_MM), Math.ceil(h * PIXELS_PER_MM)];
  const g = canvas.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  // Across grows to the left and along grows up, seen from the front.
  const at = ([across, along]: Point): Point => [(w - across) * PIXELS_PER_MM, (h - along) * PIXELS_PER_MM];
  for (const object of objects) {
    paint(g, object, false, 'transparent', at);
    const box = footprint(object);
    const middle = at([box.x + box.w / 2, box.y + box.h / 2]);
    drawPicture(g, object, { middle, scale: PIXELS_PER_MM, turn: 0, mirror: false });
  }
  return canvas;
}

function faceOf(objects: DesignObject[], card: Card, { stickerInset: inset, bleed }: Settings): Face {
  const { width, height, radius } = outlineOf(card, inset);
  const { w, h } = pageOf(card);
  const beyond = CARD_BLEED_MM + inset;
  const shape = { kind: 'box', radius: radius && radius + bleed } as const;
  return {
    objects,
    canvas: drawCard(objects, card),
    page: { x: -beyond, y: -beyond, w, h },
    clip: shapePaths(shape, width + 2 * bleed, height + 2 * bleed).map(({ closed, pts }) => ({
      closed,
      pts: pts.map(([x, y]): Point => [x - bleed, y - bleed]),
    })),
  };
}

const keyOf = ({ row, isBack }: Sticker) => `${row} ${isBack}`;

/** The cards as stickers on sheets of A4, one of which is on the screen while `isSeen`. */
export function useStickers(
  design: Design,
  stored: Settings,
  isSeen: boolean,
  onError: (e: unknown) => void,
) {
  const { card, all, data, cardsFor } = design;
  const choice = useCardChoice(design, 'all');
  const [wanted, setSheet] = useState(0);
  const latest = useRef({ cardsFor, onError });
  latest.current = { cardsFor, onError };

  const settings = useMemo(() => forStickers(stored), [stored]);
  const layout = useMemo(() => card && placesOnSheet(card, settings), [card, settings]);
  const shown = all.filter((o) => !o.hidden && (card?.hasBack || !o.cardBack));
  /** A side with nothing on it needs no sticker. */
  const sides = [false, true].filter((isBack) =>
    shown.some((o) => (o.cardBack === true) === isBack && (isPrintable(o) || o.fromData)),
  );
  const stickers = choice.rows.flatMap((row) =>
    sides.flatMap((isBack) => Array.from({ length: stored.stickerCopies }, () => ({ row, isBack }))),
  );
  const sheets = layout ? inSheets(stickers, layout.places.length) : [];
  const at = Math.max(0, Math.min(wanted, sheets.length - 1));
  const sheet = sheets[at] ?? [];

  /** Everything that a sheet is made of. */
  const partsOf = (sheet: Sticker[]): unknown[] => [
    ...[card, data.columns, data.firstNumber, data.digits, settings.stickerInset, settings.bleed],
    ...[sheet.map(keyOf).join(), ...new Set(sheet.map(({ row }) => data.rows[row]))],
    ...shown,
  ];
  const parts = useSame(partsOf(sheet));
  const [faces, setFaces] = useState<{ of: unknown[]; made: Map<string, Face> } | null>(null);
  const isDrawn = faces?.of === parts;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `parts` tells when anything on the sheet is another.
  useEffect(() => {
    if (!isSeen || isDrawn || !card || !sheet.length) return;
    let isGone = false;
    (async () => {
      const made = new Map<string, Face>();
      // One after the other, because the photos of the cards before are not all kept.
      for (const sticker of sheet) {
        if (made.has(keyOf(sticker))) continue;
        const [objects] = await latest.current.cardsFor([sticker.row], sticker.isBack);
        if (isGone) return;
        made.set(keyOf(sticker), faceOf(objects!, card, settings));
      }
      setFaces({ of: parts, made });
    })().catch((e) => isGone || latest.current.onError(e));
    return () => {
      isGone = true;
    };
  }, [isSeen, isDrawn, parts]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: as above.
  const objects = useMemo(() => {
    if (!card || !layout) return [];
    const places = layout.places.slice(0, sheet.length);
    return stickerObjects(card, settings, { ...layout, places }).map((o, i) => {
      const face = isDrawn && faces.made.get(keyOf(sheet[i]!));
      return face ? { ...o, face } : o;
    });
  }, [parts, faces]);

  /** What each sheet was made of when it was printed, and when it was cut. */
  const [printed, setPrinted] = useState<Record<number, unknown[]>>({});
  const [cut, setCut] = useState<Record<number, unknown[]>>({});
  const isCut = (n: number) => !!cut[n] && hasSame(cut[n], partsOf(sheets[n]!));

  return {
    settings,
    choice,
    sides,
    /** On the sheet that is shown. */
    objects,
    /** The numbers of the cards on each sheet, and whether it is cut already. */
    sheets: sheets.map((sheet, n) => ({
      from: sheet[0]!.row + 1,
      to: sheet.at(-1)!.row + 1,
      count: sheet.length,
      isCut: isCut(n),
    })),
    at,
    setSheet,
    /** Another one is another sheet of paper. */
    key: `${at} ${choice.from} ${choice.to} ${stored.stickerCopies}`,
    problem: !canPrintCut(settings)
      ? t('Butuh arah gulungan sumbu X.')
      : !sides.length
        ? t('Belum ada yang dicetak di kartu ini.')
        : !layout
          ? t('Kartu ini tidak muat di A4. Kecilkan ukurannya.')
          : !isDrawn
            ? t('Menyiapkan lembar…')
            : undefined,
    isOutdated: !!printed[at] && !hasSame(printed[at], parts),
    /** Returns how to forget it again. */
    notePrinted() {
      const before = printed;
      setPrinted({ ...printed, [at]: parts });
      return () => setPrinted(before);
    },
    noteCut: () => setCut({ ...cut, [at]: parts }),
  };
}
export type Stickers = ReturnType<typeof useStickers>;
