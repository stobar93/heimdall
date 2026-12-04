import React from 'react';
import { View } from 'react-native';
import { useData } from '../data';
import { dateTime, hhmm } from '../format';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import { useSetup } from '../onboarding/useSetup';
import { minuteOfDay, windowsOfDay } from '../sessions';
import type { Config, Session } from '../types';
import { Button, Card, Label, Row, Small, Title, useTheme } from '../ui';

function listNames(config: Config, s: Session): string {
  return (
    s.listIds
      .map(id => config.lists.find(l => l.id === id)?.name)
      .filter(Boolean)
      .join(', ') || 'sin listas'
  );
}

type Item = {
  key: string;
  title: string;
  subtitle: string;
  color: string;
  onPress?: () => void;
};

/** Hoy: lo importante arriba, las sesiones activas y las que quedan hoy. */
export default function Today() {
  const t = useTheme();
  const nav = useNav();
  const { status, config, pending, error, refresh } = useData();
  const { steps } = useSetup();

  if (error) {
    return (
      <Card>
        <Label>No se pudo leer el estado</Label>
        <Small color={t.danger}>{error}</Small>
        <Button title="Reintentar" onPress={refresh} />
      </Card>
    );
  }
  if (!status || !config) {
    return <Small>Cargando…</Small>;
  }

  // ---------- Importante ----------
  const important: Item[] = [];
  if (status.inMaintenance) {
    important.push({
      key: 'maintenance',
      title: 'Pausa de emergencia',
      subtitle: `Nada se bloquea hasta ${dateTime(status.maintenanceUntil)}.`,
      color: t.warn,
      onPress: () => nav.tab('settings', { name: 'emergency' }),
    });
  }
  if (status.frozen) {
    important.push({
      key: 'frozen',
      title: 'Cambio manual de hora',
      subtitle: `Todas las listas activas hasta ${dateTime(
        status.freezeUntil,
      )}.`,
      color: t.warn,
    });
  }
  for (const step of steps ?? []) {
    if (!step.done) {
      important.push({
        key: `step-${step.id}`,
        title: `Falta: ${step.title.toLowerCase()}`,
        subtitle: 'Sin este hito Heimdall no puede proteger el bloqueo.',
        color: t.danger,
        onPress: () => nav.push({ name: 'onboarding' }),
      });
    }
  }
  if (status.needsVerification || status.missingFingerprints.length) {
    important.push({
      key: 'fingerprints',
      title: 'El sistema se actualizó',
      subtitle: 'Revisa tus huellas de pantalla.',
      color: t.warn,
      onPress: () => nav.tab('settings', { name: 'fingerprints' }),
    });
  }
  if (status.nextdnsLastError) {
    important.push({
      key: 'nextdns',
      title: 'NextDNS',
      subtitle: status.nextdnsLastError,
      color: t.danger,
      onPress: () => nav.tab('settings', { name: 'nextdns' }),
    });
  }

  // ---------- Sesiones ----------
  const activeIds = new Set(status.activeSessionIds);
  const running = config.sessions.filter(x => activeIds.has(x.id));
  const runningEnd = (x: Session) =>
    x.kind === 'once'
      ? x.end
      : windowsOfDay([x], status.now).find(
          w => w.start <= status.now && w.end > status.now,
        )?.end;
  const later = windowsOfDay(config.sessions, status.now).filter(
    w => w.start > status.now,
  );

  return (
    <View>
      <Title>Hoy</Title>

      {important.length ? (
        <Card>
          <Label>Importante</Label>
          {important.map(i => (
            <Row
              key={i.key}
              title={i.title}
              subtitle={i.subtitle}
              titleColor={i.color}
              onPress={i.onPress}
            />
          ))}
        </Card>
      ) : null}

      {pending ? (
        <Card>
          <Label>Cambio pendiente</Label>
          <Small>
            Quitaste algo de una lista, una sesión o la protección. Se aplica el{' '}
            {dateTime(pending.applyAt)}. Hasta entonces sigue la versión más
            estricta.
          </Small>
          <Button
            kind="secondary"
            title="Anular el cambio"
            onPress={async () => {
              await Heimdall.cancelPending();
              refresh();
            }}
          />
        </Card>
      ) : null}

      <Card>
        <Label>Sesiones activas</Label>
        {running.map(x => {
          const end = runningEnd(x);
          return (
            <Row
              key={x.id}
              title={`● ${x.name}`}
              subtitle={`${
                end ? `Hasta ${hhmm(minuteOfDay(end))} · ` : ''
              }${listNames(config, x)}`}
              onPress={() => nav.tab('sessions', { name: 'session', id: x.id })}
            />
          );
        })}
        {!running.length ? (
          <Small color={t.muted}>
            Nada bloqueando ahora. La protección de Heimdall está en reposo.
          </Small>
        ) : null}
        <View style={{ height: 8 }} />
        <Button
          title="Bloquear ahora"
          onPress={() =>
            nav.tab('sessions', { name: 'session', id: null, mode: 'now' })
          }
        />
      </Card>

      <Card>
        <Label>Programadas para hoy</Label>
        {later.map((w, i) => (
          <Row
            key={`${w.session.id}-${i}`}
            title={w.session.name}
            subtitle={`${hhmm(minuteOfDay(w.start))}–${hhmm(
              minuteOfDay(w.end),
            )} · ${listNames(config, w.session)}`}
            onPress={() =>
              nav.tab('sessions', { name: 'session', id: w.session.id })
            }
          />
        ))}
        {!later.length ? (
          <Small color={t.muted}>No quedan sesiones para hoy.</Small>
        ) : null}
      </Card>
    </View>
  );
}
