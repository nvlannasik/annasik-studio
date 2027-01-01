import { expect, test } from 'vitest';
import { colorName } from '../src/colors';

test.each([
  ['#ffffff', 'putih'],
  ['#f5f1ea', 'putih'],
  ['#141419', 'hitam'],
  ['#808488', 'abu-abu'],
  ['#d73228', 'merah'],
  ['#c8102e', 'merah'],
  ['#f58220', 'jingga'],
  ['#6b4423', 'cokelat'],
  ['#fac81e', 'kuning'],
  ['#ffff00', 'kuning'],
  ['#1f9d4d', 'hijau'],
  ['#1f7760', 'hijau'],
  ['#3fc1e8', 'biru muda'],
  ['#1e4fc8', 'biru'],
  ['#14285a', 'biru'],
  ['#7a3fb0', 'ungu'],
  ['#f06ab0', 'merah muda'],
  ['#ffc0c0', 'merah muda'],
])('%s is called %s', (hex, name) => {
  expect(colorName(hex)).toBe(name);
});
