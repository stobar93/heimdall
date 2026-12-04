import {
  describeSession,
  isoDay,
  sessionState,
  windowsOfDay,
} from '../src/sessions';
import type { Session } from '../src/types';

// Lunes 7 de diciembre de 2026, hora local.
const monday = (h: number, m = 0) => new Date(2026, 11, 7, h, m).getTime();

const recurring = (start: number, end: number, days: number[]): Session => ({
  id: 'r',
  name: 'Trabajo',
  listIds: ['social'],
  kind: 'recurring',
  schedules: [{ days, start, end }],
  start: 0,
  end: 0,
});

test('el lunes es el día 1, como en el núcleo', () => {
  expect(isoDay(new Date(monday(9)))).toBe(1);
});

test('ventanas de hoy: recurrentes, las que cruzan la medianoche y únicas', () => {
  const once: Session = {
    id: 'o',
    name: 'Ahora',
    listIds: ['social'],
    kind: 'once',
    schedules: [],
    start: monday(20),
    end: monday(21),
  };
  const night = { ...recurring(22 * 60, 6 * 60, [7]), id: 'n' }; // domingo 22:00 → lunes 06:00
  const w = windowsOfDay(
    [recurring(8 * 60, 18 * 60, [1, 2, 3, 4, 5]), once, night],
    monday(12),
  );
  expect(w.map(x => [x.session.id, x.start, x.end])).toEqual([
    ['n', monday(0) - 2 * 3_600_000, monday(6)],
    ['r', monday(8), monday(18)],
    ['o', monday(20), monday(21)],
  ]);
  expect(windowsOfDay([recurring(8 * 60, 18 * 60, [6])], monday(12))).toEqual(
    [],
  );
});

test('estado de una sesión única', () => {
  const s: Session = {
    id: 'o',
    name: 'x',
    listIds: [],
    kind: 'once',
    schedules: [],
    start: monday(20),
    end: monday(21),
  };
  expect(sessionState(s, monday(19))).toBe('upcoming');
  expect(sessionState(s, monday(20, 30))).toBe('running');
  expect(sessionState(s, monday(21))).toBe('ended');
  expect(describeSession(s)).toBe('lun 7/12 20:00 – 21:00');
});
