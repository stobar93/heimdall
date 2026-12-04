import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { DAY_LETTERS, hhmm, parseHhmm } from './format';
import type { Schedule } from './types';
import { Chip, Input, s, Small, useTheme } from './ui';

const toggle = <T,>(arr: T[], v: T) =>
  arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];

/** Un horario semanal: días y franja HH:MM–HH:MM (puede cruzar la medianoche). */
export function ScheduleEditor({
  value,
  onChange,
  onRemove,
}: {
  value: Schedule;
  onChange: (s: Schedule) => void;
  onRemove: () => void;
}) {
  const t = useTheme();
  const [start, setStart] = useState(hhmm(value.start));
  const [end, setEnd] = useState(hhmm(value.end));
  const commit = (which: 'start' | 'end', text: string) => {
    const m = parseHhmm(text);
    if (m === null) {
      Alert.alert('Hora no válida', 'Usa el formato HH:MM, por ejemplo 08:30.');
      (which === 'start' ? setStart : setEnd)(hhmm(value[which]));
      return;
    }
    onChange({ ...value, [which]: which === 'start' ? Math.min(m, 1439) : m });
  };
  return (
    <View
      style={{
        marginBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: t.border,
        paddingBottom: 8,
      }}
    >
      <View style={s.chips}>
        {DAY_LETTERS.map((d, i) => (
          <Chip
            key={d}
            label={d}
            selected={value.days.includes(i + 1)}
            onPress={() =>
              onChange({ ...value, days: toggle(value.days, i + 1) })
            }
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ color: t.text, marginRight: 8 }}>De</Text>
        <Input
          style={{ width: 90 }}
          value={start}
          onChangeText={setStart}
          onEndEditing={() => commit('start', start)}
          keyboardType="numbers-and-punctuation"
        />
        <Text style={{ color: t.text, marginHorizontal: 8 }}>a</Text>
        <Input
          style={{ width: 90 }}
          value={end}
          onChangeText={setEnd}
          onEndEditing={() => commit('end', end)}
          keyboardType="numbers-and-punctuation"
        />
        <Pressable
          onPress={onRemove}
          style={{ marginLeft: 'auto', padding: 8 }}
        >
          <Text style={{ color: t.danger }}>Quitar</Text>
        </Pressable>
      </View>
      {value.end <= value.start ? (
        <Small>Cruza la medianoche: termina al día siguiente.</Small>
      ) : null}
    </View>
  );
}
