import { dateTime, describeSchedule, hhmm } from './format';
import type { Schedule, Session } from './types';

/** Día de la semana como en el núcleo: 1 = lunes … 7 = domingo. */
export function isoDay(d: Date): number {
  return ((d.getDay() + 6) % 7) + 1;
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Fecha local + minutos desde medianoche -> epoch ms. */
export function atMinute(dayMs: number, minute: number): number {
  const d = new Date(startOfDay(dayMs));
  d.setMinutes(minute);
  return d.getTime();
}

export function roundToMinute(ms: number): number {
  return Math.floor(ms / 60_000) * 60_000;
}

export type Window = { session: Session; start: number; end: number };

/** Ventanas de un horario semanal que tocan el día `dayMs` (incluida la que viene de la noche anterior). */
function scheduleWindows(sc: Schedule, dayMs: number): [number, number][] {
  const day0 = startOfDay(dayMs);
  const out: [number, number][] = [];
  for (const offset of [-1, 0]) {
    const d = new Date(day0);
    d.setDate(d.getDate() + offset);
    if (!sc.days.includes(isoDay(d))) {
      continue;
    }
    const start = atMinute(d.getTime(), sc.start);
    const endDay = new Date(d);
    if (sc.end <= sc.start) {
      endDay.setDate(endDay.getDate() + 1);
    }
    const end = atMinute(endDay.getTime(), sc.end);
    const dayEnd = new Date(day0);
    dayEnd.setDate(dayEnd.getDate() + 1);
    if (end > day0 && start < dayEnd.getTime()) {
      out.push([start, end]);
    }
  }
  return out;
}

/** Ventanas de hoy de todas las sesiones, ordenadas por inicio. */
export function windowsOfDay(sessions: Session[], dayMs: number): Window[] {
  const day0 = startOfDay(dayMs);
  const next = new Date(day0);
  next.setDate(next.getDate() + 1);
  const out: Window[] = [];
  for (const session of sessions) {
    if (session.kind === 'once') {
      if (session.end > day0 && session.start < next.getTime()) {
        out.push({ session, start: session.start, end: session.end });
      }
      continue;
    }
    for (const sc of session.schedules) {
      for (const [start, end] of scheduleWindows(sc, dayMs)) {
        out.push({ session, start, end });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function sessionState(
  s: Session,
  now: number,
): 'upcoming' | 'running' | 'ended' | 'recurring' {
  if (s.kind === 'recurring') {
    return 'recurring';
  }
  if (now < s.start) {
    return 'upcoming';
  }
  return now < s.end ? 'running' : 'ended';
}

export function describeSession(s: Session): string {
  if (s.kind === 'recurring') {
    return s.schedules.map(describeSchedule).join('; ') || 'sin horario';
  }
  const sameDay = startOfDay(s.start) === startOfDay(s.end - 1);
  return `${dateTime(s.start)} – ${
    sameDay ? hhmm(minuteOfDay(s.end)) : dateTime(s.end)
  }`;
}

export function minuteOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

export function duration(ms: number): string {
  const min = Math.round(ms / 60_000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) {
    return `${m} min`;
  }
  return m ? `${h} h ${m} min` : `${h} h`;
}
