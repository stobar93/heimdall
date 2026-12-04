import type { Schedule } from './types';

export const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function hhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "08:30" -> 510. Acepta "24:00". Devuelve null si no es válido. */
export function parseHhmm(s: string): number | null {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(s.trim());
  if (!m) {
    return null;
  }
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 24 || (h === 24 && min !== 0)) {
    return null;
  }
  return h * 60 + min;
}

export function describeSchedule(s: Schedule): string {
  const days = [...s.days]
    .sort((a, b) => a - b)
    .map(d => DAY_LETTERS[d - 1])
    .join(' ');
  return `${days || '—'} · ${hhmm(s.start)}–${hhmm(s.end)}`;
}

export function dateTime(ms: number): string {
  const d = new Date(ms);
  const days = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  return `${days[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1} ${hhmm(
    d.getHours() * 60 + d.getMinutes(),
  )}`;
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/** "1 sesión", "2 sesiones", "0 sesiones". */
export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Resumen de una lista: "3 apps · 1 sitio · 0 pantallas". */
export function listSummary(l: {
  apps: string[];
  domains: string[];
  fingerprints: string[];
}): string {
  return [
    count(l.apps.length, 'app', 'apps'),
    count(l.domains.length, 'sitio', 'sitios'),
    count(l.fingerprints.length, 'pantalla', 'pantallas'),
  ].join(' · ');
}
