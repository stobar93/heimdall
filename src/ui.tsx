import React, { createContext, useContext } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  useColorScheme,
  View,
  ViewStyle,
} from 'react-native';

const light = {
  bg: '#f4f5f7',
  card: '#ffffff',
  text: '#16181d',
  muted: '#5d6470',
  border: '#d9dce1',
  accent: '#2f5bd3',
  accentText: '#ffffff',
  danger: '#c0392b',
  warn: '#a86500',
  ok: '#1e7d46',
  chip: '#e8ebf0',
};
const dark: typeof light = {
  bg: '#0f1115',
  card: '#1a1d23',
  text: '#eceef2',
  muted: '#9aa1ad',
  border: '#2c313a',
  accent: '#7d9cff',
  accentText: '#0f1115',
  danger: '#ff6b5b',
  warn: '#f0b44c',
  ok: '#4cc782',
  chip: '#262a32',
};
export type Theme = typeof light;

const ThemeCtx = createContext<Theme>(light);
export const useTheme = () => useContext(ThemeCtx);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  return (
    <ThemeCtx.Provider value={scheme === 'dark' ? dark : light}>
      {children}
    </ThemeCtx.Provider>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <Text style={[s.title, { color: t.text }]}>{children}</Text>;
}

export function Label({
  children,
  muted,
}: {
  children: React.ReactNode;
  muted?: boolean;
}) {
  const t = useTheme();
  return (
    <Text style={[s.label, { color: muted ? t.muted : t.text }]}>
      {children}
    </Text>
  );
}

export function Small({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) {
  const t = useTheme();
  return <Text style={[s.small, { color: color ?? t.muted }]}>{children}</Text>;
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        s.card,
        { backgroundColor: t.card, borderColor: t.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) {
  const t = useTheme();
  const bg =
    kind === 'primary' ? t.accent : kind === 'danger' ? t.danger : t.chip;
  const fg = kind === 'secondary' ? t.text : t.accentText;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
      ]}
    >
      <Text style={[s.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        s.chip,
        {
          backgroundColor: selected ? t.accent : t.chip,
          borderColor: selected ? t.accent : t.border,
        },
      ]}
    >
      <Text style={{ color: selected ? t.accentText : t.text, fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Row({
  title,
  subtitle,
  right,
  onPress,
  titleColor,
}: {
  title: string;
  subtitle?: string;
  titleColor?: string;
  right?: React.ReactNode;
  onPress?: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={[s.row, { borderBottomColor: t.border }]}
    >
      <View style={s.rowText}>
        <Text style={{ color: titleColor ?? t.text, fontSize: 16 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: t.muted, fontSize: 13, marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

export function Check({ checked }: { checked: boolean }) {
  const t = useTheme();
  return (
    <View
      style={[
        s.check,
        {
          borderColor: checked ? t.accent : t.border,
          backgroundColor: checked ? t.accent : 'transparent',
        },
      ]}
    >
      {checked ? (
        <Text style={{ color: t.accentText, fontSize: 14, fontWeight: '700' }}>
          ✓
        </Text>
      ) : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  const t = useTheme();
  return (
    <TextInput
      placeholderTextColor={t.muted}
      {...props}
      style={[
        s.input,
        { color: t.text, borderColor: t.border, backgroundColor: t.card },
        props.style,
      ]}
    />
  );
}

export function Banner({ text, color }: { text: string; color: string }) {
  return (
    <View style={[s.banner, { borderLeftColor: color }]}>
      <Text style={{ color, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '700', marginBottom: 12 },
  label: { fontSize: 16, fontWeight: '600', marginBottom: 6 },
  small: { fontSize: 13, lineHeight: 18 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  button: {
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginVertical: 4,
  },
  buttonText: { fontSize: 15, fontWeight: '600' },
  chip: {
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 8,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, paddingRight: 8 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginBottom: 8,
  },
  banner: {
    borderLeftWidth: 4,
    paddingLeft: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  spacer: { height: 12 },
});
