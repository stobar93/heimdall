import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useData } from '../data';
import { dateTime } from '../format';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import { Button, Card, Input, Label, Small, Title, useTheme } from '../ui';

export default function NextDns() {
  const t = useTheme();
  const nav = useNav();
  const { status, refresh } = useData();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  if (!status) {
    return null;
  }

  const sync = async () => {
    setBusy(true);
    try {
      const err = await Heimdall.syncNow();
      await refresh();
      Alert.alert(
        err ? 'Error al sincronizar' : 'Sincronizado',
        err ?? 'Los perfiles de NextDNS están al día.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Title>Bloqueo web (NextDNS)</Title>
      <Small>
        Heimdall crea en tu cuenta de NextDNS un perfil permisivo (bloquea
        anuncios) y un perfil por cada combinación de listas que puede estar
        activa a la vez. Los perfiles se preparan con conexión; después Heimdall
        solo cambia el DNS privado del teléfono según los horarios, sin
        necesitar red. Tu VPN queda libre.
      </Small>
      <View style={{ height: 12 }} />
      <Card>
        <Label>Estado</Label>
        <Small>
          Clave de API:{' '}
          {status.nextdnsConfigured
            ? 'guardada (cifrada en el teléfono)'
            : 'no configurada'}
        </Small>
        <Small>Perfiles creados: {status.nextdnsProfiles}</Small>
        <Small>
          Última sincronización:{' '}
          {status.nextdnsLastSync ? dateTime(status.nextdnsLastSync) : 'nunca'}
        </Small>
        {status.nextdnsSyncNeeded ? (
          <Small color={t.warn}>
            Hay cambios por sincronizar (se hará al haber red).
          </Small>
        ) : null}
        {status.nextdnsLastError ? (
          <Small color={t.danger}>
            Último error: {status.nextdnsLastError}
          </Small>
        ) : null}
        <Small>DNS privado actual: {status.dnsHost || 'sin definir'}</Small>
      </Card>
      <Card>
        <Label>Clave de API</Label>
        <Small>Está en my.nextdns.io › Cuenta › API.</Small>
        <Input
          value={key}
          onChangeText={setKey}
          placeholder="Pega aquí la clave"
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <Button
          title="Guardar clave"
          disabled={!key.trim() || busy}
          onPress={async () => {
            await Heimdall.setNextDnsApiKey(key.trim());
            setKey('');
            await sync();
          }}
        />
      </Card>
      <Button
        kind="secondary"
        title={busy ? 'Sincronizando…' : 'Sincronizar ahora'}
        disabled={busy || !status.nextdnsConfigured}
        onPress={sync}
      />
      <Button kind="secondary" title="Volver" onPress={nav.pop} />
    </View>
  );
}
