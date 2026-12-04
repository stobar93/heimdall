import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useData } from '../data';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import { Button, Card, Small, Title, useTheme } from '../ui';

export function PhraseWords({ phrase }: { phrase: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {phrase.split(' ').map((w, i) => (
        <Text
          key={i}
          style={{
            width: '50%',
            color: t.text,
            fontSize: 18,
            paddingVertical: 4,
          }}
        >
          {i + 1}. {w}
        </Text>
      ))}
    </View>
  );
}

export default function PhraseSetup() {
  const nav = useNav();
  const { refresh } = useData();
  const [phrase, setPhrase] = useState<string | null>(null);

  return (
    <View>
      <Title>Frase de emergencia</Title>
      <Small>
        Con estas 12 palabras puedes pausar Heimdall 30 minutos sin conexión
        (por ejemplo, para desinstalarlo). Anótalas en papel y guárdalas lejos
        del teléfono. Heimdall solo guarda un resumen cifrado y no podrá
        mostrártelas otra vez.
      </Small>
      <View style={{ height: 12 }} />
      {phrase ? (
        <>
          <Card>
            <PhraseWords phrase={phrase} />
          </Card>
          <Button
            title="Ya la anoté"
            onPress={() => {
              setPhrase(null);
              refresh();
              nav.pop();
            }}
          />
        </>
      ) : (
        <Button
          title="Generar frase"
          onPress={async () => {
            try {
              setPhrase(await Heimdall.createPhrase());
            } catch (e) {
              Alert.alert(
                'No se pudo crear',
                String((e as Error).message ?? e),
              );
            }
          }}
        />
      )}
    </View>
  );
}
