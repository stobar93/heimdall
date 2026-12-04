import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { normalizeDomain, SITE_CATALOG } from '../catalog';
import { useData } from '../data';
import { DAY_LETTERS, dateTime, hhmm, newId, parseHhmm } from '../format';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import type { BlockList, InstalledApp, Schedule } from '../types';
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

const empty = (): BlockList => ({
  id: newId('lista'),
  name: '',
  apps: [],
  domains: [],
  fingerprints: [],
  schedules: [{ days: [1, 2, 3, 4, 5], start: 8 * 60, end: 18 * 60 }],
  locked: false,
});

const toggle = <T,>(arr: T[], v: T) =>
  arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];

export default function ListEditor({ id }: { id: string | null }) {
  const t = useTheme();
  const nav = useNav();
  const { config, refresh } = useData();
  const original = id ? config?.lists.find(l => l.id === id) : undefined;
  const [draft, setDraft] = useState<BlockList>(() => original ?? empty());
  const [mode, setMode] = useState<'main' | 'apps' | 'sites'>('main');
  const [saving, setSaving] = useState(false);

  if (!config) {
    return null;
  }
  const set = (patch: Partial<BlockList>) =>
    setDraft(d => ({ ...d, ...patch }));

  if (mode === 'apps') {
    return (
      <AppPicker
        selected={draft.apps}
        onDone={apps => {
          set({ apps });
          setMode('main');
        }}
      />
    );
  }
  if (mode === 'sites') {
    return (
      <SitePicker
        selected={draft.domains}
        onDone={domains => {
          set({ domains });
          setMode('main');
        }}
      />
    );
  }

  const save = async (lists: BlockList[]) => {
    setSaving(true);
    try {
      const r = await Heimdall.save({ ...config, lists });
      await refresh();
      Alert.alert(
        'Guardado',
        r.appliedNow
          ? 'Los cambios ya están activos.'
          : `Lo que endurece ya está activo. Lo que relaja se aplicará el ${dateTime(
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
    if (!draft.name.trim()) {
      Alert.alert('Ponle un nombre a la lista');
      return;
    }
    const lists = original
      ? config.lists.map(l => (l.id === draft.id ? draft : l))
      : [...config.lists, draft];
    save(lists);
  };

  const onDelete = () =>
    Alert.alert(
      'Borrar lista',
      'Se borrará dentro de 24 h. Hasta entonces sigue bloqueando.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar',
          style: 'destructive',
          onPress: () => save(config.lists.filter(l => l.id !== draft.id)),
        },
      ],
    );

  const fpById = new Map(config.fingerprints.map(f => [f.id, f]));

  return (
    <View>
      <Title>
        {draft.locked ? draft.name : original ? 'Editar lista' : 'Nueva lista'}
      </Title>
      {draft.locked ? (
        <Small>
          Esta lista protege a Heimdall. Está siempre activa y solo admite
          añadir pantallas.
        </Small>
      ) : (
        <Input
          value={draft.name}
          onChangeText={name => set({ name })}
          placeholder="Nombre de la lista"
        />
      )}

      {!draft.locked ? (
        <>
          <Card>
            <Label>Apps ({draft.apps.length})</Label>
            {draft.apps.map(p => (
              <Row
                key={p}
                title={p}
                right={
                  <Chip
                    label="Quitar"
                    onPress={() =>
                      set({ apps: draft.apps.filter(x => x !== p) })
                    }
                  />
                }
              />
            ))}
            <Button
              kind="secondary"
              title="Elegir apps instaladas"
              onPress={() => setMode('apps')}
            />
          </Card>

          <Card>
            <Label>Sitios web ({draft.domains.length})</Label>
            <View style={s.chips}>
              {draft.domains.map(d => (
                <Chip
                  key={d}
                  label={`${d}  ✕`}
                  onPress={() =>
                    set({ domains: draft.domains.filter(x => x !== d) })
                  }
                />
              ))}
            </View>
            <Button
              kind="secondary"
              title="Añadir sitios"
              onPress={() => setMode('sites')}
            />
            <Small>Se bloquean con NextDNS y también los subdominios.</Small>
          </Card>
        </>
      ) : null}

      <Card>
        <Label>Pantallas ({draft.fingerprints.length})</Label>
        {config.fingerprints.map(f => (
          <Row
            key={f.id}
            title={f.name}
            subtitle={`${f.pkg} · ${f.activity.split('.').pop()}${
              f.verified ? '' : ' · sin verificar'
            }`}
            right={<Check checked={draft.fingerprints.includes(f.id)} />}
            onPress={() =>
              set({ fingerprints: toggle(draft.fingerprints, f.id) })
            }
          />
        ))}
        {draft.fingerprints
          .filter(fid => !fpById.has(fid))
          .map(fid => (
            <Row
              key={fid}
              title="Huella nueva (se guarda al guardar la lista)"
              subtitle={fid}
              right={<Check checked />}
            />
          ))}
        <Button
          kind="secondary"
          title="Grabar una pantalla nueva"
          onPress={() =>
            nav.push({
              name: 'record',
              onSaved: fid =>
                setDraft(d => ({
                  ...d,
                  fingerprints: [...d.fingerprints, fid],
                })),
            })
          }
        />
      </Card>

      {!draft.locked ? (
        <Card>
          <Label>Horarios de bloqueo</Label>
          {draft.schedules.map((sc, i) => (
            <ScheduleEditor
              key={i}
              value={sc}
              onChange={v =>
                set({
                  schedules: draft.schedules.map((x, j) => (j === i ? v : x)),
                })
              }
              onRemove={() =>
                set({ schedules: draft.schedules.filter((_, j) => j !== i) })
              }
            />
          ))}
          <Button
            kind="secondary"
            title="Añadir horario"
            onPress={() =>
              set({
                schedules: [
                  ...draft.schedules,
                  { days: [1, 2, 3, 4, 5], start: 9 * 60, end: 17 * 60 },
                ],
              })
            }
          />
          {draft.schedules.length === 0 ? (
            <Small color={t.warn}>Sin horarios la lista nunca bloquea.</Small>
          ) : null}
        </Card>
      ) : null}

      <Button
        title={saving ? 'Guardando…' : 'Guardar'}
        onPress={onSave}
        disabled={saving}
      />
      {original && !draft.locked ? (
        <Button
          kind="danger"
          title="Borrar lista"
          onPress={onDelete}
          disabled={saving}
        />
      ) : null}
      <Button kind="secondary" title="Cancelar" onPress={nav.pop} />
    </View>
  );
}

function ScheduleEditor({
  value,
  onChange,
  onRemove,
}: {
  value: Schedule;
  onChange: (s: Schedule) => void;
  onRemove: () => void;
}) {
  const t = useTheme();
  const [start, setStart] = useState(hhmm(value.start));
  const [end, setEnd] = useState(hhmm(value.end));
  const commit = (which: 'start' | 'end', text: string) => {
    const m = parseHhmm(text);
    if (m === null) {
      Alert.alert('Hora no válida', 'Usa el formato HH:MM, por ejemplo 08:30.');
      (which === 'start' ? setStart : setEnd)(hhmm(value[which]));
      return;
    }
    onChange({ ...value, [which]: which === 'start' ? Math.min(m, 1439) : m });
  };
  return (
    <View
      style={{
        marginBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: t.border,
        paddingBottom: 8,
      }}
    >
      <View style={s.chips}>
        {DAY_LETTERS.map((d, i) => (
          <Chip
            key={d}
            label={d}
            selected={value.days.includes(i + 1)}
            onPress={() =>
              onChange({ ...value, days: toggle(value.days, i + 1) })
            }
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ color: t.text, marginRight: 8 }}>De</Text>
        <Input
          style={{ width: 90 }}
          value={start}
          onChangeText={setStart}
          onEndEditing={() => commit('start', start)}
          keyboardType="numbers-and-punctuation"
        />
        <Text style={{ color: t.text, marginHorizontal: 8 }}>a</Text>
        <Input
          style={{ width: 90 }}
          value={end}
          onChangeText={setEnd}
          onEndEditing={() => commit('end', end)}
          keyboardType="numbers-and-punctuation"
        />
        <Pressable
          onPress={onRemove}
          style={{ marginLeft: 'auto', padding: 8 }}
        >
          <Text style={{ color: t.danger }}>Quitar</Text>
        </Pressable>
      </View>
      {value.end <= value.start ? (
        <Small>Cruza la medianoche: termina al día siguiente.</Small>
      ) : null}
    </View>
  );
}

function AppPicker({
  selected,
  onDone,
}: {
  selected: string[];
  onDone: (apps: string[]) => void;
}) {
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [chosen, setChosen] = useState<string[]>(selected);
  const [q, setQ] = useState('');
  useEffect(() => {
    Heimdall.installedApps()
      .then(setApps)
      .catch(() => setApps([]));
  }, []);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (apps ?? []).filter(
      a =>
        !needle ||
        a.label.toLowerCase().includes(needle) ||
        a.pkg.includes(needle),
    );
  }, [apps, q]);
  return (
    <View>
      <Title>Elegir apps</Title>
      <Input value={q} onChangeText={setQ} placeholder="Buscar" />
      <Button
        title={`Listo (${chosen.length})`}
        onPress={() => onDone(chosen)}
      />
      {apps === null ? <Small>Cargando apps…</Small> : null}
      {shown.map(a => (
        <Row
          key={a.pkg}
          title={a.label}
          subtitle={a.pkg}
          right={<Check checked={chosen.includes(a.pkg)} />}
          onPress={() => setChosen(c => toggle(c, a.pkg))}
        />
      ))}
    </View>
  );
}

function SitePicker({
  selected,
  onDone,
}: {
  selected: string[];
  onDone: (d: string[]) => void;
}) {
  const t = useTheme();
  const [chosen, setChosen] = useState<string[]>(selected);
  const [typed, setTyped] = useState('');
  const addTyped = () => {
    const d = normalizeDomain(typed);
    if (!d) {
      Alert.alert('Dominio no válido', 'Escribe algo como ejemplo.com');
      return;
    }
    setChosen(c => (c.includes(d) ? c : [...c, d]));
    setTyped('');
  };
  return (
    <View>
      <Title>Añadir sitios</Title>
      <Card>
        <Label>Escribir un dominio</Label>
        <Input
          value={typed}
          onChangeText={setTyped}
          placeholder="ejemplo.com"
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={addTyped}
        />
        <Button kind="secondary" title="Añadir" onPress={addTyped} />
      </Card>
      {SITE_CATALOG.map(g => (
        <Card key={g.name}>
          <Label>{g.name}</Label>
          <View style={s.chips}>
            {g.sites.map(site => {
              const on = site.domains.every(d => chosen.includes(d));
              return (
                <Chip
                  key={site.name}
                  label={site.name}
                  selected={on}
                  onPress={() =>
                    setChosen(c =>
                      on
                        ? c.filter(d => !site.domains.includes(d))
                        : [...new Set([...c, ...site.domains])],
                    )
                  }
                />
              );
            })}
          </View>
        </Card>
      ))}
      <Small color={t.muted}>
        Seleccionados: {chosen.join(', ') || 'ninguno'}
      </Small>
      <Button
        title={`Listo (${chosen.length})`}
        onPress={() => onDone(chosen)}
      />
    </View>
  );
}
