import { describe, expect, test } from 'vitest';
import {
  addRows,
  type CardData,
  columnsOf,
  emptyFields,
  fillWords,
  matchPhotos,
  NO_DATA,
  putCells,
  readTable,
  removeColumn,
  renameField,
  rowName,
} from '../src/table';

const people = (columns: string[], ...rows: string[][]): CardData => ({
  ...NO_DATA,
  columns,
  rows: rows.map((cells) => ({ cells })),
});

describe('reading a table', () => {
  test('cells copied from a spreadsheet are set apart by tabs, so a comma is only a comma', () => {
    expect(readTable('nama\tjabatan\nBudi, S.Kom\tKasir\r\n\r\nSiti\t\n')).toEqual([
      ['nama', 'jabatan'],
      ['Budi, S.Kom', 'Kasir'],
      ['Siti', ''],
    ]);
  });
  test('quotes keep signs, quotes and new lines together', () => {
    expect(readTable('nama,alamat\n"Budi, S.Kom","Jl. ""Mawar"" 1\nBandung"\n')).toEqual([
      ['nama', 'alamat'],
      ['Budi, S.Kom', 'Jl. "Mawar" 1\nBandung'],
    ]);
  });
  test('a file from an Indonesian Excel has semicolons, and can start with an invisible sign', () => {
    expect(readTable('\uFEFFnama;gaji\nBudi;1,5\nSiti;2,5')).toEqual([
      ['nama', 'gaji'],
      ['Budi', '1,5'],
      ['Siti', '2,5'],
    ]);
  });
  test('a list of names is one column, also when some have a comma', () => {
    expect(readTable('Budi, S.Kom\nSiti\nAndi')).toEqual([['Budi, S.Kom'], ['Siti'], ['Andi']]);
  });
  test('a quote inside a word is only a sign', () => {
    expect(readTable('nama\tukuran\nBudi\t5" x 3"')).toEqual([
      ['nama', 'ukuran'],
      ['Budi', '5" x 3"'],
    ]);
  });
  test('nothing is no rows', () => expect(readTable(' \n\n')).toEqual([]));
});

describe('adding rows', () => {
  test('the first row gives the names when it holds one that is known', () => {
    const { data, added } = addRows(NO_DATA, readTable('Nama\tKota\nBudi\tBogor'), ['nama', 'jabatan']);
    expect(added).toBe(1);
    // The columns that the card uses come first, and keep how they are written there.
    expect(data.columns).toEqual(['nama', 'jabatan', 'Kota']);
    expect(data.rows).toEqual([{ cells: ['Budi', '', 'Bogor'] }]);
  });
  test('names of columns are known by how they start', () => {
    const { data } = addRows(NO_DATA, readTable('NIP\tNama Lengkap\n001\tBudi'), []);
    expect(data.columns).toEqual(['NIP', 'Nama Lengkap']);
    expect(data.rows).toEqual([{ cells: ['001', 'Budi'] }]);
    expect(rowName(data, 0)).toBe('Budi');
  });
  test('without names the cells follow the columns, and more of them get a number', () => {
    const { data } = addRows(NO_DATA, [['Budi', 'Kasir', 'Bogor']], ['nama', 'jabatan']);
    expect(data.columns).toEqual(['nama', 'jabatan', 'kolom 3']);
    expect(addRows(NO_DATA, [['Budi']], []).data.columns).toEqual(['nama']);
  });
  test('a longer list pasted again only adds who is new, and keeps the photos', () => {
    const photo = { data: Uint8Array.of(1), zoom: 1, x: 0.5, y: 0.5 };
    const before = { ...people(['nama', 'jabatan'], ['Budi', 'Kasir']) };
    before.rows[0]!.photo = photo;
    const { data, added, known } = addRows(before, readTable('nama\tjabatan\nBudi\tKasir\nSiti\tAdmin'), []);
    expect([added, known]).toEqual([1, 1]);
    expect(data.rows).toEqual([{ cells: ['Budi', 'Kasir'], photo }, { cells: ['Siti', 'Admin'] }]);
  });
  test('two people who are alike in one list are two people', () => {
    expect(addRows(NO_DATA, [['Budi'], ['Budi']], []).added).toBe(2);
  });
  test('empty rows give way, and columns with the same or no name stay apart', () => {
    const { data } = addRows(people(['nama'], ['']), readTable('nama\tnama\t\nBudi\tSiti\tx'), []);
    expect(data.columns).toEqual(['nama', 'nama 2', 'kolom 3']);
    expect(data.rows).toEqual([{ cells: ['Budi', 'Siti', 'x'] }]);
  });
  test('a name cannot hold the signs around it', () => {
    expect(
      addRows(
        NO_DATA,
        [
          ['nama', 'a{b}\nc'],
          ['1', '2'],
        ],
        [],
      ).data.columns,
    ).toEqual(['nama', 'a b c']);
  });
});

describe('changing cells', () => {
  const photo = { data: Uint8Array.of(1), zoom: 1, x: 0.5, y: 0.5 };
  const data = people(['nama'], ['Budi'], ['Siti']);
  data.rows[1]!.photo = photo;
  test('from one cell on, with new rows and columns where they are needed', () => {
    const cells = [['Kasir', 'Bogor'], ['Admin']];
    const next = putCells(data, ['nama', 'jabatan'], cells, { row: 1, column: 1 });
    expect(next.columns).toEqual(['nama', 'jabatan', 'kolom 3']);
    expect(next.rows).toEqual([
      { cells: ['Budi'] },
      { cells: ['Siti', 'Kasir', 'Bogor'], photo },
      { cells: ['', 'Admin', ''] },
    ]);
  });
  test('a column goes with what is in it', () => {
    const two = people(['nama', 'x', 'kota'], ['Budi', '1', 'Bogor'], ['Siti']);
    expect(removeColumn(two, 1)).toEqual(people(['nama', 'kota'], ['Budi', 'Bogor'], ['Siti']));
  });
  test('another name of a column is used in the text too', () => {
    expect(renameField('{Nama} {kota} {no}', 'nama', 'Nama Lengkap')).toBe('{Nama Lengkap} {kota} {no}');
  });
});

describe('words for one card', () => {
  const data = { ...people(['Nama', 'jabatan'], ['Budi', 'Kasir'], ['Siti', '']), firstNumber: 9 };
  test('fields are filled in, whatever the case', () => {
    expect(fillWords('{nama} - { JABATAN }', data, 0)).toBe('Budi - Kasir');
    expect(fillWords('{nama}{kota}', data, 1)).toBe('Siti');
    expect(fillWords('tanpa kolom {}', data, 0)).toBe('tanpa kolom {}');
  });
  test('a value is not filled in again', () => {
    expect(fillWords('{nama}', people(['nama', 'x'], ['{x} $&', 'y']), 0)).toBe('{x} $&');
  });
  test('the number follows the order, unless the table has one', () => {
    expect([0, 1].map((i) => fillWords('No. {no}', data, i))).toEqual(['No. 009', 'No. 010']);
    expect(fillWords('{no}', people(['No'], ['A-7']), 0)).toBe('A-7');
  });
  test('tells what is empty, once', () => {
    expect(emptyFields(['{nama} {jabatan}', '{jabatan} {kota} {no}'], data, 1)).toEqual(['jabatan', 'kota']);
  });
  test('columns that the card uses are there before the table has them', () => {
    expect(columnsOf(data, ['{kota}, {no}', '{nama}', 'x'])).toEqual(['Nama', 'jabatan', 'kota']);
  });
  test('a card is called after its person', () => {
    expect([
      rowName(data, 0),
      rowName(people(['nip'], ['12']), 0),
      rowName(people(['nip'], ['']), 0),
    ]).toEqual(['Budi', '12', '']);
  });
});

describe('photos by the name of their file', () => {
  const rows = people(
    ['nama', 'foto'],
    ['Budi Santoso', ''],
    ['Siti', 'IMG_01.jpg'],
    ['Andi', ''],
    ['Andi', ''],
  );
  test('are matched with the photo column, or else the name', () => {
    expect(matchPhotos(['budi_santoso.JPG', 'img_01.png', 'siti.jpg'], rows)).toEqual({
      found: [
        [0, 0],
        [1, 1],
      ],
      left: ['siti.jpg'],
    });
  });
  test('who shares a name is not guessed, nor is one of two photos', () => {
    expect(matchPhotos(['andi.jpg', 'budi santoso.jpg', 'Budi-Santoso.png'], rows)).toEqual({
      found: [],
      left: ['andi.jpg', 'budi santoso.jpg', 'Budi-Santoso.png'],
    });
  });
});
