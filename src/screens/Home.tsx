import React from 'react';
import { Alert, PermissionsAndroid, Text, View } from 'react-native';
import { useData } from '../data';
import { dateTime, describeSchedule } from '../format';
import { Heimdall } from '../native';
import { useNav } from '../nav';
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

const PKG = 'io.github.stobar93.heimdall';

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

  const missing: { title: string; how: string; action?: () => void }[] = [];
  if (!status.writeSecureSettings) {
    missing.push({
      title: 'Permiso para restablecer ajustes',
      how: `Desde el PC: adb shell pm grant ${PKG} android.permission.WRITE_SECURE_SETTINGS`,
    });
  }
  if (!status.accessibility) {
    missing.push({
      title: 'Servicio de accesibilidad',
      how: 'Actívalo en Ajustes > Accesibilidad > Aplicaciones instaladas > Heimdall. Con el permiso anterior se reactiva solo.',
      action: () => Heimdall.openAccessibilitySettings(),
    });
  }
  if (!status.deviceAdmin) {
    missing.push({
      title: 'Administrador de dispositivo (impide desinstalar)',
      how: `Desde el PC: adb shell dpm set-active-admin ${PKG}/.service.AdminReceiver`,
    });
  }
  if (!status.batteryUnrestricted) {
    missing.push({
      title: 'Batería sin restricciones',
      how: 'Evita que One UI duerma al guardián. Añade también Heimdall a "Apps que nunca se suspenden".',
      action: () => Heimdall.openBatterySettings(),
    });
  }

  const active = new Set(status.activeListIds);
  const fpName = new Map(config.fingerprints.map(f => [f.id, f.name]));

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
      {!status.hasPhrase ? (
        <Card>
          <Label>Crea tu frase de emergencia</Label>
          <Small>
            12 palabras para pausar Heimdall 30 minutos sin conexión. Anótala en
            papel.
          </Small>
          <Button
            title="Crear frase"
            onPress={() => nav.push({ name: 'phrase' })}
          />
        </Card>
      ) : null}

      {missing.length ? (
        <Card>
          <Label>Falta configurar</Label>
          {missing.map(m => (
            <View key={m.title} style={{ marginBottom: 10 }}>
              <Text style={{ color: t.danger, fontWeight: '600' }}>
                {m.title}
              </Text>
              <Small>{m.how}</Small>
              {m.action ? (
                <Button
                  kind="secondary"
                  title="Abrir ajustes"
                  onPress={m.action}
                />
              ) : null}
            </View>
          ))}
          <Button
            kind="secondary"
            title="Permitir notificaciones"
            onPress={() =>
              PermissionsAndroid.request(
                'android.permission.POST_NOTIFICATIONS',
              )
            }
          />
        </Card>
      ) : null}

      {pending ? (
        <Card>
          <Label>Cambio pendiente</Label>
          <Small>
            Relajaste alguna lista. El cambio se aplica el{' '}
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
        <Label>Listas de bloqueo</Label>
        {config.lists.map(l => (
          <Row
            key={l.id}
            title={`${active.has(l.id) ? '● ' : '○ '}${l.name}`}
            subtitle={
              l.locked
                ? `Siempre activa · ${
                    l.fingerprints.map(id => fpName.get(id) ?? id).join(', ') ||
                    'sin pantallas'
                  }`
                : `${l.apps.length} apps · ${l.domains.length} sitios · ${
                    l.fingerprints.length
                  } pantallas · ${
                    l.schedules.map(describeSchedule).join('; ') ||
                    'sin horario'
                  }`
            }
            onPress={() => nav.push({ name: 'list', id: l.id })}
          />
        ))}
        <View style={{ height: 8 }} />
        <Button
          title="Nueva lista"
          onPress={() => nav.push({ name: 'list', id: null })}
        />
      </Card>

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
