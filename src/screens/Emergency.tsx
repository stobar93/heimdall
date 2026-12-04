import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useData } from '../data';
import { dateTime } from '../format';
import { isHandTyped } from '../handTyped';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import { Button, Card, Input, Label, Small, Title, useTheme } from '../ui';
import { PhraseWords } from './PhraseWords';

export default function Emergency() {
  const t = useTheme();
  const nav = useNav();
  const { status, refresh } = useData();
  const [input, setInput] = useState('');
  const [rejected, setRejected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newPhrase, setNewPhrase] = useState<string | null>(null);
  if (!status) {
    return null;
  }

  if (newPhrase) {
    return (
      <View>
        <Title>Tu nueva frase</Title>
        <Small color={t.warn}>
          La frase que usaste ya no sirve. Anota esta y sustituye la copia en
          papel.
        </Small>
        <Card style={{ marginTop: 12 }}>
          <PhraseWords phrase={newPhrase} />
        </Card>
        <Button title="Ya la anoté" onPress={() => setNewPhrase(null)} />
      </View>
    );
  }

  if (status.inMaintenance) {
    return (
      <View>
        <Title>Pausa de emergencia</Title>
        <Small>
          Hasta {dateTime(status.maintenanceUntil)} no se bloquea nada, el
          guardián no reactiva la accesibilidad y el DNS está en el perfil
          permisivo. Tus datos no se tocan.
        </Small>
        <View style={{ height: 12 }} />
        <Card>
          <Label>Para desinstalar Heimdall</Label>
          <Small>
            1. Quita el administrador de dispositivo. 2. Desinstala desde
            Ajustes › Aplicaciones o con adb uninstall.
          </Small>
          <Button
            kind="danger"
            title="Quitar administrador"
            disabled={!status.deviceAdmin}
            onPress={async () => {
              try {
                await Heimdall.removeAdmin();
                refresh();
              } catch (e) {
                Alert.alert('No se pudo', String((e as Error).message ?? e));
              }
            }}
          />
        </Card>
        <Button
          title="Terminar la pausa ahora"
          onPress={async () => {
            await Heimdall.endMaintenance();
            refresh();
            nav.pop();
          }}
        />
        <Button kind="secondary" title="Volver" onPress={nav.pop} />
      </View>
    );
  }

  const submit = async () => {
    setBusy(true);
    try {
      const r = await Heimdall.enterEmergency(input);
      if (r.ok) {
        setInput('');
        setNewPhrase(r.newPhrase);
        refresh();
      } else {
        Alert.alert(
          'Frase incorrecta',
          r.unknownWords.length
            ? `Palabras que no están en la lista: ${r.unknownWords.join(', ')}`
            : 'Revisa el orden de las palabras.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Title>Emergencia</Title>
      <Small>
        Escribe a mano tus 12 palabras separadas por espacios. Heimdall se
        pausará 30 minutos y generará una frase nueva. No hace falta conexión.
        Las tildes y mayúsculas dan igual.
      </Small>
      <View style={{ height: 12 }} />
      {!status.hasPhrase ? (
        <Small color={t.danger}>Todavía no has creado una frase.</Small>
      ) : (
        <>
          <Input
            value={input}
            onChangeText={next => {
              // Solo a mano: nada de pegar, sugerencias ni autocompletado.
              if (isHandTyped(input, next)) {
                setInput(next);
                setRejected(false);
              } else {
                setRejected(true);
              }
            }}
            placeholder="palabra1 palabra2 …"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
            spellCheck={false}
            contextMenuHidden
            // Teclado sin sugerencias ni chips del portapapeles en Gboard y Samsung.
            keyboardType="visible-password"
            multiline
            style={{ minHeight: 90, textAlignVertical: 'top' }}
          />
          {rejected ? (
            <Small color={t.warn}>
              Escribe las palabras letra a letra: no se puede pegar ni usar
              sugerencias del teclado.
            </Small>
          ) : null}
          <Button
            title={busy ? 'Comprobando…' : 'Pausar 30 minutos'}
            disabled={busy || !input.trim()}
            onPress={submit}
          />
        </>
      )}
      <Button kind="secondary" title="Volver" onPress={nav.pop} />
    </View>
  );
}
