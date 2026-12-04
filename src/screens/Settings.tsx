import React from 'react';
import { View } from 'react-native';
import { useData } from '../data';
import { count } from '../format';
import { useNav } from '../nav';
import { useSetup } from '../onboarding/useSetup';
import { Card, Label, Row, Small, Title, useTheme } from '../ui';

/** Ajustes: protección de Heimdall, huellas, NextDNS, emergencia y primeros pasos. */
export default function Settings() {
  const t = useTheme();
  const nav = useNav();
  const { status, config } = useData();
  const { steps } = useSetup();
  if (!status || !config) {
    return null;
  }
  const fpName = new Map(config.fingerprints.map(f => [f.id, f.name]));
  const screens = config.protection.map(id => fpName.get(id) ?? id);
  const done = steps ? steps.filter(x => x.done).length : 0;

  return (
    <View>
      <Title>Ajustes</Title>

      <Card>
        <Label>Protección de Heimdall</Label>
        <Small color={status.protectionActive ? t.ok : t.muted}>
          {status.protectionActive
            ? '● Activa: hay una lista bloqueando.'
            : '○ En reposo: no hay ninguna lista activa.'}
        </Small>
        <Small>
          {status.protectionActive
            ? 'Heimdall bloquea estas pantallas y vuelve a encender la accesibilidad si la apagas.'
            : 'Puedes desactivar o desinstalar Heimdall. La protección vuelve en cuanto empiece una sesión.'}
        </Small>
        <Small>
          Pantallas protegidas: {screens.join(', ') || 'ninguna todavía'}
        </Small>
      </Card>

      <Card>
        <Row
          title="Huellas de pantalla"
          subtitle={`${count(
            config.fingerprints.length,
            'grabada',
            'grabadas',
          )} · se usan en listas y en la protección`}
          onPress={() => nav.push({ name: 'fingerprints' })}
        />
        <Row
          title="Bloqueo web (NextDNS)"
          subtitle={
            status.nextdnsConfigured
              ? `DNS privado actual: ${status.dnsHost || 'sin definir'}`
              : 'Sin configurar'
          }
          onPress={() => nav.push({ name: 'nextdns' })}
        />
        <Row
          title="Emergencia"
          subtitle={
            status.inMaintenance
              ? 'Pausa de emergencia en curso'
              : 'Pausa de 30 minutos con tu frase de 12 palabras'
          }
          onPress={() => nav.push({ name: 'emergency' })}
        />
        <Row
          title="Primeros pasos"
          subtitle={`${done} de ${
            steps?.length ?? 6
          } hitos del camino al Bifröst`}
          onPress={() => nav.push({ name: 'onboarding' })}
        />
      </Card>

      <Small>
        Añadir siempre es inmediato. Quitar algo de una lista se aplica en la
        próxima sesión que la use. Acortar una sesión recurrente o quitar
        pantallas de la protección espera 24 h.
      </Small>
    </View>
  );
}
