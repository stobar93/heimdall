import React from 'react';
import { Alert, View } from 'react-native';
import { useData } from '../data';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import { Button, Card, Label, Small, Title, useTheme } from '../ui';

export default function Fingerprints() {
  const t = useTheme();
  const nav = useNav();
  const { config, status, refresh } = useData();
  if (!config || !status) {
    return null;
  }
  const missing = new Set(status.missingFingerprints);
  const usedBy = (id: string) =>
    config.lists.filter(l => l.fingerprints.includes(id)).map(l => l.name);

  const remove = (id: string) =>
    Alert.alert(
      'Borrar huella',
      'Se quitará de todas las listas dentro de 24 h.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar',
          style: 'destructive',
          onPress: async () => {
            await Heimdall.save({
              lists: config.lists.map(l => ({
                ...l,
                fingerprints: l.fingerprints.filter(x => x !== id),
              })),
              fingerprints: config.fingerprints.filter(f => f.id !== id),
            });
            refresh();
          },
        },
      ],
    );

  return (
    <View>
      <Title>Huellas de pantalla</Title>
      <Small>
        Cada huella identifica una pantalla por su app y activity (y, si hace
        falta, por los ids de sus vistas). Se pueden usar en varias listas. Tras
        una actualización del sistema, confirma que siguen funcionando.
      </Small>
      <View style={{ height: 12 }} />
      {config.fingerprints.map(f => {
        const state = missing.has(f.id)
          ? {
              text: 'La activity ya no existe: vuelve a grabarla',
              color: t.danger,
            }
          : f.verified
          ? { text: 'Verificada', color: t.ok }
          : { text: 'Sin verificar tras actualizar el sistema', color: t.warn };
        return (
          <Card key={f.id}>
            <Label>{f.name}</Label>
            <Small>{f.pkg}</Small>
            <Small>{f.activity}</Small>
            <Small>
              {f.viewIds.length
                ? `${f.viewIds.length} ids de vistas`
                : 'Solo activity'}
            </Small>
            <Small>Listas: {usedBy(f.id).join(', ') || 'ninguna'}</Small>
            <Small color={state.color}>{state.text}</Small>
            {!f.verified && !missing.has(f.id) ? (
              <Button
                kind="secondary"
                title="Sigue bloqueando bien"
                onPress={async () => {
                  await Heimdall.verifyFingerprint(f.id);
                  refresh();
                }}
              />
            ) : null}
            <Button
              kind="secondary"
              title="Volver a grabar"
              onPress={() => nav.push({ name: 'record', replaceId: f.id })}
            />
            <Button kind="danger" title="Borrar" onPress={() => remove(f.id)} />
          </Card>
        );
      })}
      <Button
        title="Grabar una pantalla nueva"
        onPress={() => nav.push({ name: 'record' })}
      />
      <Button kind="secondary" title="Volver" onPress={nav.pop} />
    </View>
  );
}
