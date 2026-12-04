import React, { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { normalizeDomain, SITE_CATALOG } from '../catalog';
import { useData } from '../data';
import { dateTime, newId } from '../format';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import type { BlockList, InstalledApp } from '../types';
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
});

const toggle = <T,>(arr: T[], v: T) =>
  arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];

export default function ListEditor({ id }: { id: string | null }) {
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
          : `Lo que añadiste ya está activo. Lo que quitaste se aplica el ${dateTime(
              r.pendingApplyAt ?? 0,
            )}, al terminar la ventana en curso.`,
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
      'Si la lista está activa ahora, se borra al terminar la ventana en curso. Si no, al instante.',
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
      <Title>{original ? 'Editar lista' : 'Nueva lista'}</Title>
      <Input
        value={draft.name}
        onChangeText={name => set({ name })}
        placeholder="Nombre de la lista"
      />

      <Card>
        <Label>Apps ({draft.apps.length})</Label>
        {draft.apps.map(p => (
          <Row
            key={p}
            title={p}
            right={
              <Chip
                label="Quitar"
                onPress={() => set({ apps: draft.apps.filter(x => x !== p) })}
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

      <Card>
        <Label>Pantallas ({draft.fingerprints.length})</Label>
        {config.fingerprints
          // Las pantallas que protegen a Heimdall no van en las listas: rigen con cualquier lista activa.
          .filter(
            f =>
              !config.protection.includes(f.id) ||
              draft.fingerprints.includes(f.id),
          )
          .map(f => (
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

      <Button
        title={saving ? 'Guardando…' : 'Guardar'}
        onPress={onSave}
        disabled={saving}
      />
      {original ? (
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
