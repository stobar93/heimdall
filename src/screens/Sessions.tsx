import React from 'react';
import { View } from 'react-native';
import { useData } from '../data';
import { useNav } from '../nav';
import { describeSession, sessionState } from '../sessions';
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

/** Sesiones: en curso, próximas y recurrentes, y los accesos para crear una nueva. */
export default function Sessions() {
  const t = useTheme();
  const nav = useNav();
  const { config, status } = useData();
  if (!config || !status) {
    return null;
  }
  const now = status.now;
  const active = new Set(status.activeSessionIds);
  const running = config.sessions.filter(x => active.has(x.id));
  const upcoming = config.sessions
    .filter(x => x.kind === 'once' && sessionState(x, now) === 'upcoming')
    .sort((a, b) => a.start - b.start);
  const recurring = config.sessions.filter(x => x.kind === 'recurring');

  const section = (title: string, items: Session[], empty: string) => (
    <Card>
      <Label>{title}</Label>
      {items.map(x => (
        <Row
          key={x.id}
          title={`${active.has(x.id) ? '● ' : ''}${x.name}`}
          subtitle={`${describeSession(x)} · ${listNames(config, x)}`}
          onPress={() => nav.push({ name: 'session', id: x.id })}
        />
      ))}
      {!items.length ? <Small color={t.muted}>{empty}</Small> : null}
    </Card>
  );

  return (
    <View>
      <Title>Sesiones</Title>
      <Small>
        Una sesión activa tus listas de bloqueo durante un tiempo: una sola vez
        (ahora o más tarde) o cada semana.
      </Small>
      <View style={{ height: 8 }} />
      <Button
        title="Bloquear ahora"
        onPress={() => nav.push({ name: 'session', id: null, mode: 'now' })}
      />
      <Button
        kind="secondary"
        title="Programar para más tarde"
        onPress={() => nav.push({ name: 'session', id: null, mode: 'later' })}
      />
      <Button
        kind="secondary"
        title="Nueva sesión recurrente"
        onPress={() =>
          nav.push({ name: 'session', id: null, mode: 'recurring' })
        }
      />
      {section('En curso', running, 'Ninguna sesión bloqueando ahora.')}
      {section('Próximas', upcoming, 'No hay sesiones únicas programadas.')}
      {section('Recurrentes', recurring, 'No hay sesiones recurrentes.')}
      <Button kind="secondary" title="Volver" onPress={nav.pop} />
    </View>
  );
}
