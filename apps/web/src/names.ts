/** More would take the browser too long. */
export const MOST_PEOPLE = 200;

/**
 * One person per line, with a column for each text of the design: `Budi, 10`. A tab, as in cells copied from a
 * spreadsheet, or a semicolon is taken before a comma. `wrong` holds the numbers of lines with too many columns.
 */
export function readNames(list: string, columns: number): { rows: string[][]; wrong: number[] } {
  const rows: string[][] = [];
  const wrong: number[] = [];
  list.split(/\r?\n/).forEach((line, i) => {
    const sign = ['\t', ';', ','].find((s) => line.includes(s));
    const cells = (columns > 1 && sign ? line.split(sign) : [line]).map((cell) => cell.trim());
    if (cells.length > columns) wrong.push(i + 1);
    if (cells.some(Boolean)) rows.push(Array.from({ length: columns }, (_, k) => cells[k] ?? ''));
  });
  return { rows, wrong };
}
