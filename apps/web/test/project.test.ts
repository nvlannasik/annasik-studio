import { describe, expect, test } from 'vitest';
import { type Project, parseProject, readProject, writeProject } from '../src/project';
import { qrFrame } from '../src/qr';
import { NO_DATA } from '../src/table';
import { NO_LAYERS, NO_MOCKUP } from '../src/useDesign';

// biome-ignore lint/suspicious/noExplicitAny: these tests break the file on purpose.
type Loose = any;
const spec = {
  text: 'Budi',
  letterSpacing: 0.1,
  stretch: 0.8,
  lineHeight: 1.2,
  align: 'center',
  weld: true,
  fontId: 'Punyaku',
  cut: 'both',
  outline: 1.5,
} as const;
const placed = { height: 5, rotate: 90, across: 1.5, along: 0, notes: [] } as const;
const project: Project = {
  objects: [
    {
      ...placed,
      id: 3,
      group: 9,
      file: 'logo.svg',
      width: 10.1,
      paths: [
        {
          closed: true,
          pts: [
            [0, 0],
            [1 / 3, 0],
            [0.1, 5],
          ],
        },
      ],
      box: { x: 0, y: 0, w: 1 / 3, h: 5 },
      notes: ['catatan'],
      svg: {
        art: { source: '<svg xmlns="http://www.w3.org/2000/svg"/>', region: { x: -1, y: 0, w: 3, h: 6 } },
        lines: [
          {
            closed: false,
            pts: [
              [0, 0],
              [1, 2],
            ],
          },
        ],
        cut: 'outline',
        distance: 0.4,
        isColored: true,
      },
      drawing: {
        shapes: [
          {
            color: '#2040e0',
            curves: [
              [
                { at: [0, 0], before: [0, 0], after: [1, 0.5], isSmooth: false },
                { at: [3, 0], before: [2, 0], after: [4, 0], isSmooth: true },
              ],
            ],
          },
        ],
        width: 3,
        height: 6,
        photo: Uint8Array.of(255, 216, 0),
      },
      recolored: [{ color: '#e02020', into: '#2040e0' }],
      onBack: true,
    },
    {
      ...placed,
      id: 4,
      file: '',
      width: 2,
      paths: [],
      box: { x: 0, y: 0, w: 2, h: 5 },
      text: { spec, scale: 2 },
      letters: [
        {
          closed: true,
          pts: [
            [0, 0],
            [1, 0],
            [1, 1],
          ],
        },
      ],
      fill: '#ff0000',
      backing: '#ffee00',
    },
    {
      ...placed,
      id: 5,
      file: 'foto.png',
      notes: [],
      width: 2,
      paths: [],
      box: { x: 0, y: 0, w: 2, h: 5 },
      image: {
        data: Uint8Array.of(137, 80, 78, 71),
        mode: 'alpha',
        sensitivity: 0.5,
        scale: 0.08,
        distance: 2,
        speck: 1,
        fillHoles: true,
      },
    },
    {
      ...placed,
      id: 6,
      file: '',
      width: 2,
      paths: [],
      box: { x: 0, y: 0, w: 2, h: 5 },
      rotate: 12.5,
      printOnly: true,
      hidden: true,
      shape: { kind: 'box', radius: 0.5, isLocked: false },
    },
  ],
  mirror: true,
  copies: 4,
  pieces: 12,
  layers: {
    isOn: true,
    count: 3,
    overlap: 1.5,
    hasFrame: true,
    order: ['#141419', '#fac81e'],
    skipped: ['#ffffff'],
    joined: [{ color: '#ffb84d', into: '#fac81e' }],
  },
  card: null,
  data: NO_DATA,
  mockup: {
    color: '#fafafa',
    chest: 520,
    x: -12.5,
    y: 90,
    photo: { data: new Uint8Array([9, 0, 255]), left: 0.2, right: 0.8, collar: 0.15 },
    back: {
      x: 3,
      y: 60,
      photo: { data: new Uint8Array([7, 0, 254]), left: 0.1, right: 0.9, collar: 0.05 },
    },
  },
  material: {
    materialWidth: 210,
    isSheet: true,
    materialLength: 297,
    margin: 5,
    gap: 3,
    weedBox: true,
    printCut: true,
    hasMarks: true,
  },
  fonts: [{ id: 'Punyaku', name: 'Punyaku', data: Uint8Array.from({ length: 70_000 }, (_, i) => i % 256) }],
};

test('a saved project comes back exactly', () => {
  expect(readProject(writeProject(project))).toEqual(project);
});
const card = { width: 85.6, height: 54, radius: 3, hasBack: true };
const photo = { data: Uint8Array.of(255, 216, 255), zoom: 1.5, x: 0.25, y: 1 };
const { text, ...frame } = project.objects[3]!;
const cards: Project = {
  ...project,
  objects: [
    { ...project.objects[3]!, photo, cardBack: true },
    { ...frame, id: 7, fromData: true },
    // A field can be wider than the card.
    { ...project.objects[1]!, across: -12.5, text: { spec, scale: 2, maxWidth: 40 } },
    { ...frame, id: 8, shape: undefined!, paths: qrFrame(), qr: { text: '{nip}' } },
  ],
  card,
  data: {
    columns: ['nama', 'nip'],
    rows: [{ cells: ['Budi, S.Kom', '001'], photo }, { cells: ['Siti'] }],
    firstNumber: 12,
    digits: 4,
  },
};
delete cards.objects[3]!.shape;

test('a card has a version of its own, so an older app refuses it instead of losing the card', () => {
  const text = writeProject(cards);
  expect(JSON.parse(text).version).toBe(3);
  expect(readProject(text)).toEqual(cards);
  expect(parseProject(structuredClone(cards))).toEqual(cards);
  expect(JSON.parse(writeProject(project)).version).toBe(1);
  for (const wrong of [{ width: 0 }, { radius: -1 }, { hasBack: 1 }])
    expect(() => parseProject({ ...cards, card: { ...card, ...wrong } })).toThrow('rusak');
  for (const wrong of [{ zoom: 0.5 }, { x: 2 }, { data: 5 }, { data: '%' }])
    expect(() =>
      parseProject({ ...cards, objects: [{ ...cards.objects[0], photo: { ...photo, ...wrong } }] }),
    ).toThrow('rusak');
  for (const wrong of [
    { columns: [1] },
    { digits: 0 },
    { firstNumber: 1.5 },
    { rows: [{ cells: 'Budi' }] },
    { rows: [{ cells: [], photo: { ...photo, zoom: 9 } }] },
    { rows: Array.from({ length: 201 }, () => ({ cells: [] })) },
  ])
    expect(() => parseProject({ ...cards, data: { ...cards.data, ...wrong } })).toThrow('rusak');
});
test('a card from before there was a table still opens', () => {
  const old = JSON.parse(writeProject({ ...cards, objects: cards.objects.slice(0, 1) }));
  delete old.data;
  old.version = 2;
  expect(readProject(JSON.stringify(old)).data).toEqual(NO_DATA);
});
test('what is cut may not lie past the edge', () => {
  const objects = [{ ...project.objects[1]!, across: -1 }];
  expect(() => parseProject({ ...project, objects })).toThrow('rusak');
});
test('a project from before there were cards is a design', () => {
  const old = JSON.parse(writeProject(project));
  delete old.card;
  expect(readProject(JSON.stringify(old)).card).toBeNull();
});
test('a project from before the weeding box and printing still opens', () => {
  const old = JSON.parse(writeProject(project));
  delete old.material.weedBox;
  delete old.material.printCut;
  delete old.material.hasMarks;
  expect(readProject(JSON.stringify(old)).material).toMatchObject({
    weedBox: false,
    printCut: false,
    hasMarks: false,
  });
});
test('a project from before the cost was known holds one item', () => {
  const old = JSON.parse(writeProject(project));
  delete old.pieces;
  expect(readProject(JSON.stringify(old)).pieces).toBe(1);
});
test('a project from before the color layers opens with one color', () => {
  const old = JSON.parse(writeProject(project));
  delete old.layers;
  expect(readProject(JSON.stringify(old)).layers).toEqual(NO_LAYERS);
});
test('projects from before there were shirts still open', () => {
  const old = JSON.parse(writeProject(project));
  delete old.mockup;
  expect(readProject(JSON.stringify(old)).mockup).toEqual(NO_MOCKUP);
});
test('shirts from before they had a back still open', () => {
  const old = JSON.parse(writeProject(project));
  delete old.mockup.back;
  expect(readProject(JSON.stringify(old)).mockup).toEqual({ ...project.mockup, back: NO_MOCKUP.back });
});
test('layers from before colors could be joined still open', () => {
  const old = JSON.parse(writeProject(project));
  delete old.layers.joined;
  expect(readProject(JSON.stringify(old)).layers).toEqual({ ...project.layers, joined: [] });
});
test('a text from before the outline is cut as it was', () => {
  const old = JSON.parse(writeProject(project));
  delete old.objects[1].text.spec.cut;
  delete old.objects[1].text.spec.outline;
  delete old.objects[1].text.spec.stretch;
  expect(readProject(JSON.stringify(old)).objects[1]!.text!.spec).toEqual({
    ...spec,
    cut: 'text',
    outline: 0,
    stretch: 1,
  });
});
test('the browser copy is checked in the same way', () => {
  expect(parseProject(structuredClone(project))).toEqual(project);
});

describe('files that cannot be used', () => {
  const broken = (change: (p: Loose) => void) => () => {
    const copy = JSON.parse(writeProject(project));
    change(copy);
    return readProject(JSON.stringify(copy));
  };
  test('something else', () => {
    expect(() => readProject('bukan json')).toThrow('bukan proyek Annasik Studio');
    expect(() => readProject('{"a":1}')).toThrow('bukan proyek Annasik Studio');
    expect(() => readProject('null')).toThrow('bukan proyek Annasik Studio');
  });
  test('a newer version', () => {
    expect(
      broken((p) => {
        p.version = 99;
      }),
    ).toThrow('versi app yang lebih baru');
  });
  test.each<[string, (p: Loose) => void]>([
    [
      'missing number',
      (p) => {
        p.objects[0].width = null;
      },
    ],
    [
      'color of a drawing that could break out of its SVG',
      (p) => {
        p.objects[0].drawing.shapes[0].color = '#fff"/><script>';
      },
    ],
    [
      'drawing with a handle that is nowhere',
      (p) => {
        p.objects[0].drawing.shapes[0].curves[0][0].after = [1];
      },
    ],
    [
      'size of zero',
      (p) => {
        p.objects[0].width = 0;
      },
    ],
    [
      'negative place',
      (p) => {
        p.objects[0].across = -1;
      },
    ],
    [
      'color with something else in it',
      (p) => {
        p.objects[1].fill = 'url(https://a.b)';
      },
    ],
    [
      'layer color with something else in it',
      (p) => {
        p.layers.order = ['url(https://a.b)'];
      },
    ],
    [
      'shirt that is as wide as nothing',
      (p) => {
        p.mockup.photo.right = p.mockup.photo.left;
      },
    ],
    [
      'joined color with something else in it',
      (p) => {
        p.layers.joined[0].into = 'red';
      },
    ],
    [
      'too many layers',
      (p) => {
        p.layers.count = 1000;
      },
    ],
    [
      'overlap below zero',
      (p) => {
        p.layers.overlap = -1;
      },
    ],
    [
      'unknown shape',
      (p) => {
        p.objects[3].shape.kind = 'star';
      },
    ],
    [
      'odd turn',
      (p) => {
        p.objects[0].rotate = 400;
      },
    ],
    [
      'point that is no number',
      (p) => {
        p.objects[0].paths[0].pts[1] = ['1', 2];
      },
    ],
    [
      'path without points',
      (p) => {
        p.objects[0].paths[0].pts = [];
      },
    ],
    [
      'too many copies',
      (p) => {
        p.copies = 1e9;
      },
    ],
    [
      'half a copy',
      (p) => {
        p.copies = 1.5;
      },
    ],
    [
      'material without width',
      (p) => {
        p.material.materialWidth = 0;
      },
    ],
    [
      'text that is no text',
      (p) => {
        p.objects[1].text.spec.text = {};
      },
    ],
    [
      'unknown alignment',
      (p) => {
        p.objects[1].text.spec.align = 'x';
      },
    ],
    [
      'font that is not in the file',
      (p) => {
        p.fonts = [];
      },
    ],
  ])('%s', (_name, change) => {
    expect(broken(change)).toThrow('rusak');
  });
  test('machine settings in the file are ignored', () => {
    const read = broken((p) => {
      p.material.init = 'PD9999,9999;';
      p.init = 'x';
    })();
    expect(read.material).toEqual(project.material);
    expect(read).not.toHaveProperty('init');
  });
});
