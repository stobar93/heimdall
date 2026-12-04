import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../ui';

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
