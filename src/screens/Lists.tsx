import React from 'react';
import { View } from 'react-native';
import { useData } from '../data';
import { useNav } from '../nav';
import { Button, Card, Row, Small, Title, useTheme } from '../ui';

/** Biblioteca de listas de bloqueo. Una lista no bloquea sola: la activa una sesión. */
export default function Lists() {
  const t = useTheme();
  const nav = useNav();
  const { status, config } = useData();
  if (!status || !config) {
    return null;
  }
  const active = new Set(status.activeListIds);
  return (
    <View>
      <Title>Listas de bloqueo</Title>
      <Small>
        Cada lista agrupa apps, sitios web y pantallas. Para que bloquee, úsala
        en una sesión.
      </Small>
      <View style={{ height: 8 }} />
      <Card>
        {config.lists.map(l => {
          const uses = config.sessions.filter(x =>
            x.listIds.includes(l.id),
          ).length;
          return (
            <Row
              key={l.id}
              title={`${active.has(l.id) ? '● ' : ''}${l.name}`}
              subtitle={`${l.apps.length} apps · ${l.domains.length} sitios · ${
                l.fingerprints.length
              } pantallas · ${uses ? `${uses} sesiones` : 'sin sesiones'}`}
              onPress={() => nav.push({ name: 'list', id: l.id })}
            />
          );
        })}
        {!config.lists.length ? (
          <Small color={t.muted}>
            Todavía no hay listas. Crea la primera con las apps y sitios que no
            quieres abrir.
          </Small>
        ) : null}
      </Card>
      <Button
        title="Nueva lista"
        onPress={() => nav.push({ name: 'list', id: null })}
      />
    </View>
  );
}
