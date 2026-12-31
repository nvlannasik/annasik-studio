import { bounds, type Path, rotateItems } from '@jinka/core';
import { describe, expect, test } from 'vitest';
import { NEW_CARD } from '../src/card';
import { fill, problemsOf, SMALLEST_TEXT, unfill } from '../src/fill';
import { qrOf } from '../src/qr';
import { type CardData, NO_DATA } from '../src/table';
import type { DesignObject, TextSpec } from '../src/useDesign';

/** Letters of 1 mm wide that stand on 0 and hang 1 mm below it. */
const letters = (words: string): Path[] =>
  words
    ? [
        {
          closed: true,
          pts: [
            [0, -4],
            [words.length, -4],
            [words.length, 1],
            [0, 1],
          ],
        },
      ]
    : [];
const lines = (_: TextSpec, words: string) => ({ paths: letters(words), letters: [], notes: [] });
const photo = { data: Uint8Array.of(1), zoom: 1, x: 0.5, y: 0.5 };
const data: CardData = {
  ...NO_DATA,
  columns: ['nama'],
  rows: [
    { cells: ['Budi'], photo },
    { cells: ['Siti Nurhaliza Kusumawardhani Prameswari Wijayakusuma'] },
    { cells: [''] },
    { cells: ['Budi Santoso Wijaya'] },
  ],
};
const at = (row: number) => ({ data, row, card: NEW_CARD, lines });

function text(words: string, align: TextSpec['align'], more: Partial<DesignObject> = {}): DesignObject {
  const paths = letters(words);
  const spec = { text: words, align } as TextSpec;
  return {
    id: 1,
    file: '',
    notes: [],
    letters: [],
    paths,
    box: bounds(paths),
    width: words.length,
    height: 5,
    rotate: 0,
    across: 40,
    along: 20,
    printOnly: true,
    text: { spec, scale: 1 },
    ...more,
  };
}
const left = (o: DesignObject) => o.across + o.width;

describe('text with the words of one row', () => {
  test('keeps its edge and its line, and what it says in the layout', () => {
    const layout = text('{nama}', 'left');
    const shown = fill(layout, at(0));
    expect(shown.width).toBe(4);
    expect(left(shown)).toBeCloseTo(left(layout));
    expect(shown.text!.spec.text).toBe('{nama}');
  });
  test('shrinks to stay within the safe line, but never below 60%', () => {
    // The left edge is 46 mm from the right corner of the page, and the safe line 5 mm.
    const layout = text('{nama}', 'left', { across: 40 });
    const long = fill(layout, at(1));
    expect(long.width).toBeCloseTo(41, 0);
    expect(long.filled!.isTooLong).toBe(false);
    const tight = fill(text('{nama}', 'left', { across: 14 }), at(1));
    expect(tight.text!.scale).toBe(SMALLEST_TEXT);
    expect(tight.filled!.isTooLong).toBe(true);
    expect(left(tight)).toBeCloseTo(20);
  });
  test('in the middle it has as much room on both sides', () => {
    // Its middle is 23 mm from the right corner, so 18 mm from the safe line.
    const shown = fill(text('{nama}', 'center', { across: 20 }), at(1));
    expect(shown.width).toBeCloseTo(36, 0);
    expect(shown.across + shown.width / 2).toBeCloseTo(23, 1);
  });
  test('upright it has the height of the card', () => {
    const shown = fill(text('{nama}', 'left', { rotate: 90, across: 40, along: 47 }), at(3));
    expect(shown.text!.scale).toBeLessThanOrEqual(1);
    expect(shown.filled!.isTooLong).toBe(false);
  });
  test('a width of its own goes before the safe line', () => {
    const layout = text('{nama}', 'left');
    layout.text!.maxWidth = 15;
    expect(fill(layout, at(3)).width).toBeCloseTo(15, 1);
  });
  test('without fields or rows it stays as it is', () => {
    const plain = text('Kasir', 'left');
    expect(fill(plain, at(0))).toBe(plain);
    const layout = text('{nama}', 'left');
    expect(fill(layout, { ...at(0), data: NO_DATA })).toBe(layout);
  });
  test('without words there is nothing to print', () => {
    expect(fill(text('{nama}', 'left'), at(2)).paths).toEqual([]);
  });
});

describe('back to the layout', () => {
  test.each([
    ['left', 0],
    ['center', 0],
    ['right', 0],
    ['left', 90],
    ['center', 33],
  ] as const)('%s, turned by %i, nothing changes when nothing was changed', (align, rotate) => {
    const layout = text('{nama}', align, { rotate });
    for (const row of [0, 1, 2, 3]) expect(unfill(fill(layout, at(row)), NEW_CARD)).toEqual(layout);
  });
  test('moving one card moves the text as far on the others', () => {
    const layout = text('{nama}', 'center');
    const shown = fill(layout, at(1));
    const moved = unfill({ ...shown, across: shown.across + 3, along: shown.along - 2 }, NEW_CARD);
    expect(moved.across).toBeCloseTo(layout.across + 3);
    expect(moved.along).toBeCloseTo(layout.along - 2);
    expect(moved.text!.scale).toBe(1);
  });
  test('turning looks the same afterwards', () => {
    const [turned] = rotateItems([fill(text('{nama}', 'left'), at(0))], 30);
    const again = fill(unfill(turned!, NEW_CARD), at(0));
    expect(again.across).toBeCloseTo(turned!.across, 3);
    expect(again.along).toBeCloseTo(turned!.along, 3);
  });
  test('a size that was chosen while the text was shrunk is what is seen afterwards', () => {
    const shown = fill(text('{nama}', 'left'), at(1));
    for (const factor of [0.8, 1.3]) {
      const scale = shown.text!.scale * factor;
      const width = shown.width * factor;
      const changed = {
        ...shown,
        // The left edge stays, so there is no more room than before.
        across: left(shown) - width,
        width,
        height: shown.height * factor,
        text: { ...shown.text!, scale },
      };
      expect(fill(unfill(changed, NEW_CARD), at(1)).text!.scale).toBeCloseTo(scale, 2);
    }
  });
});

describe('photos and codes', () => {
  const frame: DesignObject = { ...text('x', 'left'), fromData: true };
  delete frame.text;
  test('a frame has the photo of the row, and never one of somebody else', () => {
    const layout = { ...frame, photo: { ...photo, data: Uint8Array.of(9) } };
    expect(fill(layout, at(0)).photo).toBe(photo);
    const empty = fill(layout, at(1));
    expect(empty.photo).toBeUndefined();
    expect(unfill(empty, NEW_CARD)).toEqual(layout);
    // Without a table it shows the picture that it was made with.
    expect(fill(layout, { ...at(0), data: NO_DATA })).toBe(layout);
  });
  test('a code says what the row has, in the same place', () => {
    const layout = { ...frame, fromData: undefined, qr: { text: 'https://contoh.id/{nama}' } };
    const shown = fill(layout, at(0));
    expect(shown.letters!.length).toBeGreaterThan(3);
    expect(shown).toMatchObject({ width: layout.width, across: layout.across });
    expect(shown.letters).not.toEqual(fill(layout, at(1)).letters);
    expect(unfill(shown, NEW_CARD)).toEqual(layout);
  });
  test('a code has white around it, as wide as four of its squares', () => {
    const { letters, squares } = qrOf('halo')!;
    const { x, y, w } = bounds(letters);
    // The smallest one has 21 squares, and 4 more on each side.
    expect(squares).toBe(29);
    expect(x / (x + w + x)).toBeCloseTo(4 / 29);
    expect(y).toBeCloseTo(x);
  });
  test('there is no code of nothing, or of a book', () => {
    expect(qrOf(' ')).toBeNull();
    expect(qrOf('x'.repeat(5000))).toBeNull();
  });
});

describe('what to look at before printing', () => {
  const frame: DesignObject = { ...text('x', 'left'), id: 2, fromData: true };
  delete frame.text;
  const problems = (layout: DesignObject[], row: number) =>
    problemsOf(
      layout.map((o) => fill(o, at(row))),
      data,
      row,
    );
  test('names what is missing', () => {
    const layout = [text('{nama} {jabatan}', 'left', { across: 14 }), frame];
    expect(problems(layout, 0)).toEqual(['jabatan']);
    expect(problems(layout, 1)).toEqual(['jabatan', '{nama} {jabatan} terlalu panjang', 'foto']);
    expect(problems(layout, 2)).toEqual(['nama', 'jabatan', 'foto']);
  });
  test('a code whose squares are too small to be read', () => {
    const code = { ...frame, fromData: undefined, qr: { text: '{nama}' }, width: 11, height: 11 };
    expect(problems([code], 0)).toEqual(['QR terlalu kecil']);
    expect(problems([{ ...code, width: 12, height: 12 }], 0)).toEqual([]);
  });
  test('what is hidden is not printed', () => {
    expect(problems([{ ...frame, hidden: true }], 1)).toEqual([]);
  });
  test('fields without a table are printed as they are written', () => {
    expect(problemsOf([text('{nama}', 'left')], NO_DATA, 0)).toEqual(['tabel datanya masih kosong']);
    expect(problemsOf([text('Budi', 'left')], NO_DATA, 0)).toEqual([]);
  });
});
