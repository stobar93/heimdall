import React, { useEffect } from 'react';
import { Alert, Text, useWindowDimensions, View } from 'react-native';
import { useData } from '../data';
import { dateTime, hhmm } from '../format';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import { Bifrost } from '../onboarding/Bifrost';
import { nextPending } from '../onboarding/steps';
import { useSetup } from '../onboarding/useSetup';
import { minuteOfDay, windowsOfDay } from '../sessions';
import {
  Banner,
  Button,
  Card,
  Label,
  Row,
  Small,
  Title,
  useTheme,
} from '../ui';

// El camino al Bifröst se abre solo una vez por arranque, mientras no exista la frase (primer uso).
let autoOpened = false;

/** Progreso de la configuración: el puente con sus franjas y el siguiente hito. Desaparece al completarlo. */
function SetupCard() {
  const t = useTheme();
  const nav = useNav();
  const { width } = useWindowDimensions();
  const { steps } = useSetup();
  const firstRun = steps ? !steps[0].done : false;

  useEffect(() => {
    if (firstRun && !autoOpened) {
      autoOpened = true;
      nav.push({ name: 'onboarding' });
    }
  }, [firstRun, nav]);

  if (!steps) {
    return null;
  }
  const next = nextPending(steps);
  if (next === -1) {
    return null;
  }
  const done = steps.filter(st => st.done).length;
  return (
    <Card>
      <View style={{ alignItems: 'center', marginBottom: 8 }}>
        <Bifrost
          lit={steps.map(st => st.done)}
          width={Math.min(width - 64, 260)}
        />
      </View>
      <Label>El camino al Bifröst</Label>
      <Small>
        {done} de {steps.length} hitos. Sigue: {steps[next].title.toLowerCase()}
        .
      </Small>
      <View style={{ height: 8 }} />
      <Button
        title={done ? 'Continuar el camino' : 'Empezar'}
        onPress={() => nav.push({ name: 'onboarding' })}
      />
      {steps[next].id === 'phrase' ? null : (
        <Text style={{ color: t.muted, fontSize: 12, marginTop: 4 }}>
          Sin la configuración completa, Heimdall no puede proteger el bloqueo.
        </Text>
      )}
    </Card>
  );
}

/** Las protecciones de Heimdall no son una lista: rigen mientras haya alguna lista activa. */
function ProtectionCard({
  active,
  screens,
}: {
  active: boolean;
  screens: string[];
}) {
  const t = useTheme();
  return (
    <Card>
      <Label>Protección de Heimdall</Label>
      <Small color={active ? t.ok : t.muted}>
        {active
          ? '● Activa: hay una lista bloqueando.'
          : '○ En reposo: no hay ninguna lista activa.'}
      </Small>
      <Small>
        {active
          ? 'Heimdall bloquea estas pantallas y vuelve a encender la accesibilidad si la apagas.'
          : 'Puedes desactivar o desinstalar Heimdall. La protección vuelve en cuanto empiece una lista.'}
      </Small>
      <Small>
        Pantallas protegidas: {screens.join(', ') || 'ninguna todavía'}
      </Small>
    </Card>
  );
}

export default function Home() {
  const t = useTheme();
  const nav = useNav();
  const { status, config, pending, error, refresh } = useData();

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

  const active = new Set(status.activeListIds);
  const fpName = new Map(config.fingerprints.map(f => [f.id, f.name]));
  const activeSessions = new Set(status.activeSessionIds);
  const today = windowsOfDay(config.sessions, status.now);

  return (
    <View>
      <Title>Heimdall</Title>

      {status.inMaintenance ? (
        <Banner
          color={t.warn}
          text={`Pausa de emergencia hasta ${dateTime(
            status.maintenanceUntil,
          )}. Nada se bloquea.`}
        />
      ) : null}
      {status.frozen ? (
        <Banner
          color={t.warn}
          text={`Se detectó un cambio manual de hora: todas las listas activas hasta ${dateTime(
            status.freezeUntil,
          )}.`}
        />
      ) : null}
      {status.needsVerification || status.missingFingerprints.length ? (
        <Banner
          color={t.warn}
          text="El sistema se actualizó. Revisa tus huellas de pantalla."
        />
      ) : null}
      {status.nextdnsLastError ? (
        <Banner color={t.danger} text={`NextDNS: ${status.nextdnsLastError}`} />
      ) : null}
      <SetupCard />

      {pending ? (
        <Card>
          <Label>Cambio pendiente</Label>
          <Small>
            Quitaste algo de una lista o una sesión. Se aplica el{' '}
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
        <Label>Sesiones de hoy</Label>
        {today.map((w, i) => {
          const on = activeSessions.has(w.session.id) && w.start <= status.now;
          const past = w.end <= status.now;
          return (
            <Row
              key={`${w.session.id}-${i}`}
              title={`${on && !past ? '● ' : '○ '}${w.session.name}`}
              subtitle={`${hhmm(minuteOfDay(w.start))}–${hhmm(
                minuteOfDay(w.end),
              )}${past ? ' · terminada' : on ? ' · bloqueando' : ''}`}
              onPress={() => nav.push({ name: 'session', id: w.session.id })}
            />
          );
        })}
        {!today.length ? (
          <Small color={t.muted}>No hay sesiones hoy.</Small>
        ) : null}
        <View style={{ height: 8 }} />
        <Button
          title="Bloquear ahora"
          onPress={() => nav.push({ name: 'session', id: null, mode: 'now' })}
        />
        <Button
          kind="secondary"
          title="Todas las sesiones"
          onPress={() => nav.push({ name: 'sessions' })}
        />
      </Card>

      <Card>
        <Label>Listas de bloqueo</Label>
        {config.lists.map(l => (
          <Row
            key={l.id}
            title={`${active.has(l.id) ? '● ' : '○ '}${l.name}`}
            subtitle={`${l.apps.length} apps · ${l.domains.length} sitios · ${
              l.fingerprints.length
            } pantallas · ${
              config.sessions.filter(x => x.listIds.includes(l.id)).length
            } sesiones`}
            onPress={() => nav.push({ name: 'list', id: l.id })}
          />
        ))}
        <View style={{ height: 8 }} />
        <Button
          title="Nueva lista"
          onPress={() => nav.push({ name: 'list', id: null })}
        />
      </Card>

      <ProtectionCard
        active={status.protectionActive}
        screens={config.protection.map(id => fpName.get(id) ?? id)}
      />

      <Card>
        <Button
          kind="secondary"
          title="Huellas de pantalla"
          onPress={() => nav.push({ name: 'fingerprints' })}
        />
        <Button
          kind="secondary"
          title={`Bloqueo web (NextDNS)${
            status.nextdnsConfigured ? '' : ' · sin configurar'
          }`}
          onPress={() => nav.push({ name: 'nextdns' })}
        />
        <Button
          kind="secondary"
          title={
            status.inMaintenance ? 'Pausa de emergencia en curso' : 'Emergencia'
          }
          onPress={() => nav.push({ name: 'emergency' })}
        />
      </Card>

      <Small>DNS privado actual: {status.dnsHost || 'sin definir'}</Small>
      <Small>
        Endurecer una lista se aplica al instante. Relajarla (quitar apps,
        sitios, pantallas u horas) espera 24 h.
      </Small>
      {__DEV__ ? (
        <Button
          kind="secondary"
          title="Recargar"
          onPress={() => refresh().catch(e => Alert.alert(String(e)))}
        />
      ) : null}
    </View>
  );
}
