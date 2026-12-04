/**
 * @format
 */

import { normalizeDomain } from '../src/catalog';
import {
  count,
  describeSchedule,
  hhmm,
  listSummary,
  parseHhmm,
} from '../src/format';

test('normaliza dominios escritos a mano', () => {
  expect(normalizeDomain('https://www.Instagram.com/explore')).toBe(
    'instagram.com',
  );
  expect(normalizeDomain('temu.com.')).toBe('temu.com');
  expect(normalizeDomain('no es dominio')).toBeNull();
});

test('horas HH:MM', () => {
  expect(parseHhmm('08:30')).toBe(510);
  expect(parseHhmm('24:00')).toBe(1440);
  expect(parseHhmm('25:00')).toBeNull();
  expect(hhmm(1080)).toBe('18:00');
  expect(describeSchedule({ days: [5, 1, 2], start: 480, end: 1080 })).toBe(
    'L M V · 08:00–18:00',
  );
});

test('singular y plural en los conteos', () => {
  expect(count(1, 'sesión', 'sesiones')).toBe('1 sesión');
  expect(count(0, 'sesión', 'sesiones')).toBe('0 sesiones');
  expect(
    listSummary({ apps: ['a'], domains: ['x', 'y'], fingerprints: [] }),
  ).toBe('1 app · 2 sitios · 0 pantallas');
});
