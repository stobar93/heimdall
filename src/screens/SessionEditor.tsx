import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useData } from '../data';
import { dateTime, hhmm, newId, parseHhmm } from '../format';
import { Heimdall } from '../native';
import { SessionMode, useNav } from '../nav';
import { ScheduleEditor } from '../ScheduleEditor';
import {
  atMinute,
  duration,
  minuteOfDay,
  roundToMinute,
  sessionState,
} from '../sessions';
import type { Schedule, Session } from '../types';
import {
  Button,
  Card,
  Check,
  Chip,
  Input,
  Label,
  Row,
  s,
  Small,
  Title,
  useTheme,
} from '../ui';

const DURATIONS = [15, 30, 60, 120, 240];
const EXTEND = [15, 30, 60];
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

const toggle = <T,>(arr: T[], v: T) =>
  arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];

function dayLabel(offset: number, now: number): string {
  if (offset === 0) {
    return 'Hoy';
  }
  if (offset === 1) {
    return 'Mañana';
  }
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

/**
 * Crea o edita una sesión: una vez ahora, una vez más tarde o recurrente.
 * Las reglas (qué se aplica al instante y qué espera) las decide el núcleo al guardar.
 */
export default function SessionEditor({
  id,
  mode,
}: {
  id: string | null;
  mode?: SessionMode;
}) {
  const t = useTheme();
  const nav = useNav();
  const { config, refresh } = useData();
  const [now] = useState(() => Date.now());
  const original = id ? config?.sessions.find(x => x.id === id) : undefined;
  const state = original ? sessionState(original, now) : null;
  const kind: SessionMode = original
    ? original.kind === 'recurring'
      ? 'recurring'
      : 'later'
    : mode ?? 'now';

  const [name, setName] = useState(original?.name ?? '');
  const [listIds, setListIds] = useState<string[]>(original?.listIds ?? []);
  const [minutes, setMinutes] = useState(60);
  const [custom, setCustom] = useState('');
  const [extend, setExtend] = useState(0);
  const [dayOffset, setDayOffset] = useState(() =>
    original?.kind === 'once'
      ? Math.max(
          0,
          Math.round(
            (atMinute(original.start, 0) - atMinute(now, 0)) / 86_400_000,
          ),
        )
      : 0,
  );
  const [startText, setStartText] = useState(
    hhmm(
      original?.kind === 'once'
        ? minuteOfDay(original.start)
        : Math.min(1439, Math.ceil((minuteOfDay(now) + 1) / 15) * 15),
    ),
  );
  const [endText, setEndText] = useState(
    hhmm(
      original?.kind === 'once'
        ? minuteOfDay(original.end)
        : Math.min(1440, Math.ceil((minuteOfDay(now) + 61) / 15) * 15),
    ),
  );
  const [schedules, setSchedules] = useState<Schedule[]>(
    original?.kind === 'recurring'
      ? original.schedules
      : [{ days: [1, 2, 3, 4, 5], start: 9 * 60, end: 17 * 60 }],
  );
  const [saving, setSaving] = useState(false);

  if (!config) {
    return null;
  }

  const running = state === 'running';

  /** La sesión tal como quedaría, o un mensaje si falta algo. */
  const build = (): Session | string => {
    if (!listIds.length) {
      return 'Elige al menos una lista.';
    }
    const fallback =
      listIds
        .map(l => config.lists.find(x => x.id === l)?.name)
        .filter(Boolean)
        .join(' + ') || 'Bloqueo';
    const base = {
      id: original?.id ?? newId('ses'),
      name: name.trim() || fallback,
      listIds,
    };
    if (original && running) {
      return { ...original, ...base, end: original.end + extend * 60_000 };
    }
    if (kind === 'recurring') {
      if (!schedules.length || schedules.some(x => !x.days.length)) {
        return 'Cada horario necesita al menos un día.';
      }
      return { ...base, kind: 'recurring', schedules, start: 0, end: 0 };
    }
    if (kind === 'now') {
      const dur = custom ? Number(custom) : minutes;
      if (!Number.isFinite(dur) || dur < 1) {
        return 'Escribe una duración en minutos.';
      }
      const start = roundToMinute(Date.now());
      return {
        ...base,
        kind: 'once',
        schedules: [],
        start,
        end: start + Math.round(dur) * 60_000,
      };
    }
    const sm = parseHhmm(startText);
    const em = parseHhmm(endText);
    if (sm === null || em === null) {
      return 'Usa el formato HH:MM, por ejemplo 08:30.';
    }
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);
    const start = atMinute(day.getTime(), Math.min(sm, 1439));
    const endDay = new Date(day);
    if (em <= sm) {
      endDay.setDate(endDay.getDate() + 1);
    }
    const end = atMinute(endDay.getTime(), em);
    if (end <= Date.now()) {
      return 'Esa franja ya pasó.';
    }
    return { ...base, kind: 'once', schedules: [], start, end };
  };

  const persist = async (sessions: Session[], done: string) => {
    setSaving(true);
    try {
      const r = await Heimdall.save({ ...config, sessions });
      await refresh();
      Alert.alert(
        'Guardado',
        r.appliedNow
          ? done
          : `Lo que endurece ya está activo. El resto se aplica el ${dateTime(
              r.pendingApplyAt ?? 0,
            )}.`,
      );
      nav.pop();
    } catch (e) {
      Alert.alert('No se pudo guardar', String((e as Error).message ?? e));
    } finally {
      setSaving(false);
    }
  };

  const onSave = () => {
    const sess = build();
    if (typeof sess === 'string') {
      Alert.alert('Falta algo', sess);
      return;
    }
    const sessions = original
      ? config.sessions.map(x => (x.id === sess.id ? sess : x))
      : [...config.sessions, sess];
    persist(
      sessions,
      sess.kind === 'once' && sess.start <= Date.now()
        ? `Bloqueando hasta ${dateTime(sess.end)}.`
        : 'La sesión ya está programada.',
    );
  };

  const onDelete = () => {
    if (!original) {
      return;
    }
    const msg =
      original.kind === 'once'
        ? 'Todavía no empezó: se cancela al instante.'
        : 'Las sesiones recurrentes se borran a las 24 h. Hasta entonces siguen bloqueando.';
    Alert.alert('Borrar sesión', msg, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () =>
          persist(
            config.sessions.filter(x => x.id !== original.id),
            'Sesión cancelada.',
          ),
      },
    ]);
  };

  const title = original
    ? running
      ? 'Sesión en curso'
      : 'Editar sesión'
    : kind === 'now'
    ? 'Bloquear ahora'
    : kind === 'later'
    ? 'Programar una sesión'
    : 'Sesión recurrente';

  return (
    <View>
      <Title>{title}</Title>
      <Input
        value={name}
        onChangeText={setName}
        placeholder="Nombre (opcional)"
      />

      <Card>
        <Label>Listas que bloquea</Label>
        {config.lists.map(l => {
          const locked = running && original!.listIds.includes(l.id);
          return (
            <Row
              key={l.id}
              title={l.name}
              subtitle={`${l.apps.length} apps · ${l.domains.length} sitios · ${l.fingerprints.length} pantallas`}
              right={<Check checked={listIds.includes(l.id)} />}
              onPress={
                locked ? undefined : () => setListIds(ids => toggle(ids, l.id))
              }
            />
          );
        })}
        {!config.lists.length ? (
          <Small color={t.warn}>Primero crea una lista de bloqueo.</Small>
        ) : null}
      </Card>

      {original && running ? (
        <Card>
          <Label>Hasta {dateTime(original.end + extend * 60_000)}</Label>
          <Small>
            Una sesión en curso no se puede acortar ni cancelar. Solo se puede
            alargar o sumarle listas. Para pararla, usa la frase de emergencia.
          </Small>
          <View style={s.chips}>
            {EXTEND.map(m => (
              <Chip
                key={m}
                label={`+${duration(m * 60_000)}`}
                onPress={() => setExtend(x => x + m)}
              />
            ))}
            {extend ? (
              <Chip label="Deshacer" onPress={() => setExtend(0)} />
            ) : null}
          </View>
        </Card>
      ) : kind === 'now' ? (
        <Card>
          <Label>Duración</Label>
          <View style={s.chips}>
            {DURATIONS.map(m => (
              <Chip
                key={m}
                label={duration(m * 60_000)}
                selected={!custom && minutes === m}
                onPress={() => {
                  setCustom('');
                  setMinutes(m);
                }}
              />
            ))}
          </View>
          <Input
            value={custom}
            onChangeText={x => setCustom(x.replace(/[^0-9]/g, ''))}
            placeholder="Otra duración, en minutos"
            keyboardType="number-pad"
          />
          <Small>Empieza al guardar y no se puede cancelar.</Small>
        </Card>
      ) : kind === 'later' ? (
        <Card>
          <Label>Cuándo</Label>
          <View style={s.chips}>
            {[0, 1, 2, 3, 4, 5, 6].map(o => (
              <Chip
                key={o}
                label={dayLabel(o, now)}
                selected={dayOffset === o}
                onPress={() => setDayOffset(o)}
              />
            ))}
          </View>
          <View style={s.chips}>
            <Small>De</Small>
            <Input
              style={{ width: 90 }}
              value={startText}
              onChangeText={setStartText}
              keyboardType="numbers-and-punctuation"
            />
            <Small>a</Small>
            <Input
              style={{ width: 90 }}
              value={endText}
              onChangeText={setEndText}
              keyboardType="numbers-and-punctuation"
            />
          </View>
          <Small>
            Mientras no empiece, puedes cambiarla o cancelarla al instante.
          </Small>
        </Card>
      ) : (
        <Card>
          <Label>Horarios</Label>
          {schedules.map((sc, i) => (
            <ScheduleEditor
              key={i}
              value={sc}
              onChange={v =>
                setSchedules(xs => xs.map((x, j) => (j === i ? v : x)))
              }
              onRemove={() => setSchedules(xs => xs.filter((_, j) => j !== i))}
            />
          ))}
          <Button
            kind="secondary"
            title="Añadir horario"
            onPress={() =>
              setSchedules(xs => [
                ...xs,
                { days: [1, 2, 3, 4, 5], start: 9 * 60, end: 17 * 60 },
              ])
            }
          />
          <Small>
            Añadir horas es inmediato. Quitarlas o borrar la sesión espera 24 h.
          </Small>
        </Card>
      )}

      <Button
        title={
          saving
            ? 'Guardando…'
            : running
            ? 'Guardar'
            : kind === 'now'
            ? 'Empezar ahora'
            : 'Guardar'
        }
        onPress={onSave}
        disabled={saving}
      />
      {original && !running ? (
        <Button
          kind="danger"
          title="Borrar sesión"
          onPress={onDelete}
          disabled={saving}
        />
      ) : null}
      <Button kind="secondary" title="Cancelar" onPress={nav.pop} />
    </View>
  );
}
