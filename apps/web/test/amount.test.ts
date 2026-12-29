import { afterEach, expect, test } from 'vitest';
import { setLanguage } from '../src/i18n';
import { readAmount } from '../src/text';

afterEach(() => setLanguage('id'));

test('thousands are set apart while an amount is typed', () => {
  expect(readAmount('7000')).toEqual({ text: '7.000', value: 7000 });
  // One more digit, and one less, in what was already written that way.
  expect(readAmount('7.0000')).toEqual({ text: '70.000', value: 70000 });
  expect(readAmount('70.00')).toEqual({ text: '7.000', value: 7000 });
  expect(readAmount('1250000').text).toBe('1.250.000');
});
test('what is not a number is left out', () => {
  expect(readAmount('Rp 35.000')).toEqual({ text: '35.000', value: 35000 });
  expect(readAmount('-5')).toEqual({ text: '5', value: 5 });
  expect(readAmount('05').text).toBe('5');
  expect(readAmount('')).toEqual({ text: '', value: 0 });
  // Not more than fits.
  expect(readAmount('12345678901').text).toBe('123.456.789');
});
test('cents can be typed, with the sign of the language', () => {
  expect(readAmount('12,')).toEqual({ text: '12,', value: 12 });
  expect(readAmount('1250,505')).toEqual({ text: '1.250,50', value: 1250.5 });
  expect(readAmount(',5')).toEqual({ text: '0,5', value: 0.5 });
  setLanguage('en');
  expect(readAmount('1250.5')).toEqual({ text: '1,250.5', value: 1250.5 });
});
