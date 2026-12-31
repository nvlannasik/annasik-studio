import { t } from './i18n';
import { MOST_PEOPLE } from './names';
import type { Photo } from './useDesign';

export interface CardRow {
  /** One for each column. Missing ones at the end are empty. */
  cells: string[];
  photo?: Photo;
}
/** What differs from card to card. The layout is the same for all. */
export interface CardData {
  columns: string[];
  rows: CardRow[];
  /** Of the first card, for the field `no`, with zeros before it up to so many digits. */
  firstNumber: number;
  digits: number;
}
export const NO_DATA: CardData = { columns: [], rows: [], firstNumber: 1, digits: 3 };
export const MOST_ROWS = MOST_PEOPLE;

/** Not in the table, but always there. */
export const NUMBER_FIELD = 'no';
const FIELD = /\{([^{}\n]+)\}/g;
const keyOf = (name: string) => name.trim().toLowerCase();
const has = (names: string[], name: string) => names.some((n) => keyOf(n) === keyOf(name));
const fieldsIn = (template: string) => [...template.matchAll(FIELD)].map(([, name]) => name!.trim());
export const hasFields = (template: string) => fieldsIn(template).length > 0;

/** The cells of a text in which `sign` sets them apart. Quotes only count around a whole cell, as in CSV. */
function split(text: string, sign: string | null): string[][] {
  const rows: string[][] = [[]];
  let at = 0;
  while (at <= text.length) {
    let cell = '';
    const start = text.slice(at).match(/^[^\S\t\r\n]*"/);
    const quoted =
      start && sign && text.slice(at + start[0].length - 1).match(/^"((?:[^"]|"")*)"[^\S\t\r\n]*/);
    const next = quoted ? at + start[0].length - 1 + quoted[0].length : -1;
    const isWhole = quoted && (next >= text.length || text[next] === sign || /[\r\n]/.test(text[next]!));
    if (isWhole) {
      cell = quoted[1]!.replaceAll('""', '"');
      at = next;
    } else {
      const from = at;
      while (at < text.length && text[at] !== sign && !/[\r\n]/.test(text[at]!)) at++;
      cell = text.slice(from, at);
    }
    rows.at(-1)!.push(cell.replace(/\r\n?/g, '\n').trim());
    if (at >= text.length) break;
    if (text[at] !== sign) {
      if (text[at] === '\r' && text[at + 1] === '\n') at++;
      rows.push([]);
    }
    at++;
  }
  return rows.filter((row) => row.some(Boolean));
}

/**
 * Cells copied from a spreadsheet, or what is in a CSV file. A comma only sets cells apart when every row has as many,
 * because names have them too.
 */
export function readTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  for (const sign of ['\t', ';', ',']) {
    const rows = split(clean, sign);
    const isEven = rows.length > 0 && rows.every((row) => row.length === rows[0]!.length);
    if (rows.some((row) => row.length > 1) && (sign === '\t' || isEven)) return rows;
  }
  return split(clean, null);
}

/** All that the table has, and what the texts of the card ask for besides. */
export function columnsOf(data: CardData, templates: string[]): string[] {
  const columns = [...data.columns];
  for (const name of templates.flatMap(fieldsIn))
    if (!has(columns, name) && keyOf(name) !== NUMBER_FIELD) columns.push(name);
  return columns;
}

/**
 * Puts cells below the rows that are there. `used` are the columns that the card asks for. A row that is there already
 * is left out, so a list that has grown can be pasted again.
 */
export function addRows(
  data: CardData,
  cells: string[][],
  used: string[],
): { data: CardData; added: number; known: number } {
  const columns = [...data.columns, ...used.filter((name) => !has(data.columns, name))];
  if (!columns.length) columns.push(t('nama'));
  const [first = []] = cells;
  const headers = [...columns, 'nama', 'name', 'foto', 'photo'];
  const isHeader = first.some((cell) => cell && has(headers, cell));
  const width = Math.max(0, ...cells.map((row) => row.length));
  /** Where each cell of a row goes. */
  const places: number[] = [];
  for (let i = 0; i < width; i++) {
    const name = isHeader ? (first[i] ?? '').replace(/[{}\s]+/g, ' ').trim() : (columns[i] ?? '');
    let at = columns.findIndex((column) => name && keyOf(column) === keyOf(name));
    if (at < 0 || places.includes(at)) {
      const wanted = name || t('kolom {n}', { n: i + 1 });
      let unique = wanted;
      for (let n = 2; has(columns, unique); n++) unique = `${wanted} ${n}`;
      at = columns.push(unique) - 1;
    }
    places.push(at);
  }
  const before = data.rows.filter((row) => row.photo || row.cells.some(Boolean));
  const isKnown = (row: string[]) =>
    before.some(({ cells }) => row.every((cell, i) => cell === (cells[places[i]!] ?? '')));
  const given = isHeader ? cells.slice(1) : cells;
  const added = given
    .filter((row) => !isKnown(row))
    .map((row) => ({
      cells: columns.map((_, column) => row[places.indexOf(column)] ?? ''),
    }));
  return {
    data: { ...data, columns, rows: [...before, ...added] },
    added: added.length,
    known: given.length - added.length,
  };
}

/** null for a column that the table does not have. */
function cellOf(data: CardData, index: number, name: string): string | null {
  const column = data.columns.findIndex((c) => keyOf(c) === keyOf(name));
  if (column >= 0) return data.rows[index]?.cells[column] ?? '';
  if (keyOf(name) !== NUMBER_FIELD) return null;
  return String(data.firstNumber + index).padStart(data.digits, '0');
}
export const fillWords = (template: string, data: CardData, index: number) =>
  template.replace(FIELD, (_, name: string) => cellOf(data, index, name) ?? '');

export const renameField = (template: string, from: string, to: string) =>
  template.replace(FIELD, (field, name: string) => (keyOf(name) === keyOf(from) ? `{${to}}` : field));

/** What the card asks for and this row does not have. */
export function emptyFields(templates: string[], data: CardData, index: number): string[] {
  const names = new Map(templates.flatMap(fieldsIn).map((name) => [keyOf(name), name]));
  return [...names.values()].filter((name) => !cellOf(data, index, name));
}

const valueIn = (data: CardData, index: number, names: string[]) =>
  names.map((name) => cellOf(data, index, name)).find(Boolean) ?? '';
/** Empty when nothing is known. */
export const rowName = (data: CardData, index: number) =>
  valueIn(data, index, ['nama', 'name']) || (data.rows[index]?.cells.find(Boolean) ?? '');

const plain = (name: string) =>
  name
    .replace(/\.(png|jpe?g|webp)$/i, '')
    .replace(/[\s_-]+/g, ' ')
    .trim()
    .toLowerCase();
/** Which file belongs to which row. What fits nobody, or more than one, is left. */
export function matchPhotos(
  files: string[],
  data: CardData,
): { found: [file: number, row: number][]; left: string[] } {
  const keys = data.rows.map((_, i) => plain(valueIn(data, i, ['foto', 'photo']) || rowName(data, i)));
  const names = files.map(plain);
  const found = names.flatMap((name, file): [number, number][] => {
    const isSure =
      name &&
      names.indexOf(name) === names.lastIndexOf(name) &&
      keys.indexOf(name) === keys.lastIndexOf(name);
    return isSure && keys.includes(name) ? [[file, keys.indexOf(name)]] : [];
  });
  return { found, left: files.filter((_, i) => !found.some(([file]) => file === i)) };
}
