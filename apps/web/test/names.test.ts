import { expect, test } from 'vitest';
import { readNames } from '../src/names';

test('every line is a person, and empty lines are nobody', () => {
  expect(readNames('Budi\n\n  Siti Aminah  \r\n', 1)).toEqual({
    rows: [['Budi'], ['Siti Aminah']],
    wrong: [],
  });
});
test('a single text takes the whole line, also with a comma in it', () => {
  expect(readNames('Budi, S.Kom', 1).rows).toEqual([['Budi, S.Kom']]);
});
test('several texts are filled by columns, as typed or as copied from a spreadsheet', () => {
  expect(readNames('Budi, 10\nSiti\t7\nAni; 23', 2).rows).toEqual([
    ['Budi', '10'],
    ['Siti', '7'],
    ['Ani', '23'],
  ]);
  // A tab or a semicolon is chosen on purpose, so a comma next to it is part of the name.
  expect(readNames('Budi, S.Kom\t10', 2).rows).toEqual([['Budi, S.Kom', '10']]);
});
test('what is missing stays empty, and a line with too much is reported', () => {
  expect(readNames('Budi\n, 7', 2)).toEqual({
    rows: [
      ['Budi', ''],
      ['', '7'],
    ],
    wrong: [],
  });
  expect(readNames('Budi, 10\n\nSiti, 7, XL', 2).wrong).toEqual([3]);
  expect(readNames(',', 2).rows).toEqual([]);
});
