import { afterEach, expect, test, vi } from 'vitest';
import {
  changeKind,
  DEFAULT_SETTINGS,
  KINDS,
  loadSettings,
  needsMirror,
  pressesFromLowest,
  toPacing,
} from '../src/settings';

const load = (saved: object) => {
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
  return loadSettings();
};
afterEach(() => vi.unstubAllGlobals());

test('what was sent as fast as the panel said before, is still sent as fast', () => {
  // Then there was one number for both, and the default for the machine that shows 57 was 100.
  expect(load({ panelSpeed: 100 })).toMatchObject({ panelSpeed: 57, bladeSpeed: 100 });
  expect(load({ panelSpeed: 25 })).toMatchObject({ panelSpeed: 25, bladeSpeed: 25 });
  expect(load({ panelSpeed: 100, bladeSpeed: 180 })).toMatchObject({ panelSpeed: 100, bladeSpeed: 180 });
  expect(load({}).bladeSpeed).toBe(DEFAULT_SETTINGS.bladeSpeed);
  expect(load({ presets: { polyflex: { panelSpeed: 100, panelForce: 90 } } }).presets.polyflex).toMatchObject(
    {
      panelSpeed: 57,
      bladeSpeed: 100,
      panelForce: 90,
    },
  );
});

test('data is sent as fast as the blade really is', () => {
  const s = { ...DEFAULT_SETTINGS, panelSpeed: 20, bladeSpeed: 25 };
  expect(toPacing(s).speed).toBe(25);
  expect(toPacing({ ...s, controlOn: true, speed: 10 }).speed).toBe(10);
  expect(changeKind(s, 'polyflex').presets?.vinyl).toMatchObject({ panelSpeed: 20, bladeSpeed: 25 });
});

test('only what is put on the cloth face down is mirrored', () => {
  expect(KINDS.map(([kind]) => kind).filter(needsMirror)).toEqual(['polyflex', 'transferLight']);
});

test('both kinds of transfer paper keep their own blade and price', () => {
  const light = { ...DEFAULT_SETTINGS, ...changeKind(DEFAULT_SETTINGS, 'transferLight'), panelForce: 90 };
  const dark = { ...light, ...changeKind(light, 'transferDark') };
  expect(dark.panelForce).toBe(0);
  expect({ ...dark, ...changeKind(dark, 'transferLight') }.panelForce).toBe(90);
  expect(load(dark)).toEqual(dark);
});

test('a number can be set on the panel by counting from its lowest one', () => {
  expect([87, 57, 55, 20].map(pressesFromLowest)).toEqual([67, 37, 35, 0]);
  expect(pressesFromLowest(5)).toBe(0);
});
