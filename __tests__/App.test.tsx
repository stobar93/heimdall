/**
 * @format
 */

import { normalizeDomain } from '../src/catalog';
import { describeSchedule, hhmm, parseHhmm } from '../src/format';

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
