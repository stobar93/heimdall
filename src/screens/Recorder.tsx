import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, View } from 'react-native';
import { useData } from '../data';
import { count } from '../format';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import type { Capture, InstalledApp } from '../types';
import {
  Button,
  Card,
  Check,
  Input,
  Label,
  Row,
  Small,
  Title,
  useTheme,
} from '../ui';

const HEIMDALL_LABEL = 'Heimdall';

/**
 * Asistente de huellas: abre la app elegida, el usuario navega hasta la pantalla y toca el botón
 * flotante (o vuelve a Heimdall desde Recientes). Se guardan paquete, activity, ids de vistas y, si se elige, un encabezado.
 * Con `appInfo`, abre directamente la info de Heimdall en Ajustes y la huella se añade a la protección.
 */
export default function Recorder({
  onSaved,
  replaceId,
  appInfo,
}: {
  onSaved?: (id: string) => void;
  replaceId?: string;
  appInfo?: boolean;
}) {
  const t = useTheme();
  const nav = useNav();
  const { config, refresh } = useData();
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [q, setQ] = useState('');
  const [recording, setRecording] = useState(false);
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [useIds, setUseIds] = useState(true);
  const [header, setHeader] = useState<string | null>(null);

  const old = replaceId
    ? config?.fingerprints.find(f => f.id === replaceId)
    : undefined;

  useEffect(() => {
    Heimdall.installedApps()
      .then(setApps)
      .catch(() => {});
    if (old) {
      setName(old.name);
    }
  }, [old]);

  const pick = useCallback(
    (c: Capture) => {
      setUseIds(c.generic);
      // Info de Heimdall: el encabezado es el nombre de la app (que no se traduce).
      setHeader(
        appInfo && c.headers.includes(HEIMDALL_LABEL) ? HEIMDALL_LABEL : null,
      );
    },
    [appInfo],
  );

  const loadCaptures = useCallback(async () => {
    const c = await Heimdall.captures();
    setCaptures(c);
    if (c.length) {
      setChosen(0);
      pick(c[0]);
    }
  }, [pick]);

  useEffect(() => {
    if (!recording) {
      return;
    }
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') {
        loadCaptures();
      }
    });
    return () => sub.remove();
  }, [recording, loadCaptures]);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return apps.filter(
      a => !n || a.label.toLowerCase().includes(n) || a.pkg.includes(n),
    );
  }, [apps, q]);

  const start = async (pkg: string | null) => {
    try {
      setCaptures([]);
      setChosen(null);
      setRecording(true);
      if (pkg === null) {
        setName(n => n || 'Info de Heimdall');
        await Heimdall.startRecordingAppInfo();
      } else {
        await Heimdall.startRecording(pkg);
      }
    } catch (e) {
      setRecording(false);
      Alert.alert('No se pudo empezar', String((e as Error).message ?? e));
    }
  };

  const save = async () => {
    if (chosen === null || !config) {
      return;
    }
    const c = captures[chosen];
    try {
      await Heimdall.stopRecording();
      const id = await Heimdall.addFingerprint(
        name || c.activity.split('.').pop() || 'Pantalla',
        c,
        useIds,
        header,
      );
      if (appInfo) {
        const fresh = await Heimdall.config();
        await Heimdall.save({
          ...fresh,
          protection: [...fresh.protection.filter(x => x !== id), id],
        });
      }
      if (old) {
        // La huella nueva sustituye a la vieja en todas las listas y en la protección. Quitar la vieja espera 24 h.
        const fresh = await Heimdall.config();
        await Heimdall.save({
          ...fresh,
          lists: fresh.lists.map(l =>
            l.fingerprints.includes(old.id)
              ? {
                  ...l,
                  fingerprints: [
                    ...l.fingerprints.filter(x => x !== old.id),
                    id,
                  ],
                }
              : l,
          ),
          fingerprints: fresh.fingerprints.filter(f => f.id !== old.id),
          protection: fresh.protection.includes(old.id)
            ? [...fresh.protection.filter(x => x !== old.id), id]
            : fresh.protection,
        });
      }
      await refresh();
      onSaved?.(id);
      nav.pop();
    } catch (e) {
      Alert.alert('No se pudo guardar', String((e as Error).message ?? e));
    }
  };

  const cancel = async () => {
    await Heimdall.stopRecording().catch(() => {});
    nav.pop();
  };

  if (!recording && appInfo) {
    return (
      <View>
        <Title>Proteger la info de Heimdall</Title>
        <Small>
          Se abrirá la info de Heimdall en Ajustes. Cuando cargue, toca el botón
          flotante «Grabando huella» para volver aquí y guardarla. La huella se
          añade a la protección de Heimdall.
        </Small>
        <Small>
          Se usa «{HEIMDALL_LABEL}» como encabezado: solo se cierra la info de
          Heimdall, no la de otras apps ni la lista de aplicaciones.
        </Small>
        <Button title="Abrir la info de Heimdall" onPress={() => start(null)} />
        <Button kind="secondary" title="Cancelar" onPress={cancel} />
      </View>
    );
  }

  if (!recording) {
    return (
      <View>
        <Title>
          {old ? `Volver a grabar: ${old.name}` : 'Grabar una pantalla'}
        </Title>
        <Small>
          Elige la app. Se abrirá; ve hasta la pantalla que quieres bloquear y
          toca el botón flotante «Grabando huella» (puedes arrastrarlo). Para
          pantallas de Ajustes elige «Ajustes».
        </Small>
        <Input value={q} onChangeText={setQ} placeholder="Buscar app" />
        {shown.map(a => (
          <Row
            key={a.pkg}
            title={a.label}
            subtitle={a.pkg}
            onPress={() => start(a.pkg)}
          />
        ))}
        <Button kind="secondary" title="Cancelar" onPress={cancel} />
      </View>
    );
  }

  return (
    <View>
      <Title>Pantallas vistas</Title>
      {captures.length === 0 ? (
        <Small>
          Aún no hay pantallas. Navega en la app hasta la pantalla y toca el
          botón flotante. Si no aparece nada, comprueba que el servicio de
          accesibilidad está activo.
        </Small>
      ) : null}
      {captures.map((c, i) => (
        <Row
          key={`${c.activity}-${i}`}
          title={`${c.appLabel} · ${c.activity.split('.').pop()}`}
          subtitle={`${c.activity}\n${count(
            c.viewIds.length,
            'id de vista',
            'ids de vistas',
          )}${c.generic ? ' · activity genérica' : ''}`}
          right={<Check checked={chosen === i} />}
          onPress={() => {
            setChosen(i);
            pick(c);
          }}
        />
      ))}
      <Button kind="secondary" title="Actualizar" onPress={loadCaptures} />
      {chosen !== null ? (
        <Card style={{ marginTop: 12 }}>
          <Label>Guardar huella</Label>
          <Input
            value={name}
            onChangeText={setName}
            placeholder="Nombre (p. ej. Info de Heimdall)"
          />
          <Row
            title="Usar también los ids de vistas"
            subtitle="Necesario si la activity aloja muchas pantallas (Ajustes de One UI). Más preciso, pero puede requerir regrabar tras actualizar."
            right={<Check checked={useIds} />}
            onPress={() => setUseIds(v => !v)}
          />
          {useIds && captures[chosen].viewIds.length === 0 ? (
            <Small color={t.warn}>
              Esta pantalla no tiene ids de vistas; se usará solo la activity.
            </Small>
          ) : null}
          <Label>Encabezado (opcional)</Label>
          <Small>
            Para pantallas con la misma estructura, como la info de cada app:
            solo se bloquea si además aparece este texto. Sin encabezado no se
            lee ningún texto.
          </Small>
          <Row
            title="Sin encabezado"
            right={<Check checked={header === null} />}
            onPress={() => setHeader(null)}
          />
          {captures[chosen].headers.map(h => (
            <Row
              key={h}
              title={h}
              right={<Check checked={header === h} />}
              onPress={() => setHeader(h)}
            />
          ))}
          <Button title="Guardar" onPress={save} />
        </Card>
      ) : null}
      <Button kind="secondary" title="Cancelar" onPress={cancel} />
    </View>
  );
}
