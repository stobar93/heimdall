import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../ui';

/** Las franjas del Bifröst, de fuera hacia dentro. Una por hito. */
export const BANDS = [
  '#e5484d',
  '#f76b15',
  '#f5b81c',
  '#30a46c',
  '#0090ff',
  '#8e4ec6',
];

// Curva de salida fuerte (Emil Kowalski): arranca rápido, frena suave.
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function useReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    return () => sub.remove();
  }, []);
  return reduced;
}

/**
 * El puente como arco de anillos concéntricos recortados por la mitad.
 * Cada franja se enciende (opacidad + escala, en el hilo nativo) cuando su hito pasa a hecho.
 * Con `sequence`, las franjas se encienden una tras otra al montar: la recompensa final.
 */
export function Bifrost({
  lit,
  width,
  sequence,
  onSequenceEnd,
}: {
  lit: boolean[];
  width: number;
  sequence?: boolean;
  onSequenceEnd?: () => void;
}) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const band = Math.round(width * 0.045);
  const anims = useRef(
    BANDS.map((_, i) => new Animated.Value(!sequence && lit[i] ? 1 : 0)),
  ).current;
  const prev = useRef(lit);

  useEffect(() => {
    if (!sequence) {
      return;
    }
    if (reduced) {
      anims.forEach(a => a.setValue(1));
      onSequenceEnd?.();
      return;
    }
    Animated.stagger(
      140,
      anims.map(a =>
        Animated.timing(a, {
          toValue: 1,
          duration: 520,
          easing: EASE_OUT,
          useNativeDriver: true,
        }),
      ),
    ).start(() => onSequenceEnd?.());
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sequence, reduced]);

  useEffect(() => {
    if (sequence) {
      return;
    }
    lit.forEach((on, i) => {
      if (on === prev.current[i]) {
        return;
      }
      if (reduced || !on) {
        anims[i].setValue(on ? 1 : 0);
      } else {
        Animated.timing(anims[i], {
          toValue: 1,
          duration: 420,
          easing: EASE_OUT,
          useNativeDriver: true,
        }).start();
      }
    });
    prev.current = lit;
  }, [lit, sequence, reduced, anims]);

  const ring = (i: number, color: string) => {
    const inset = i * band;
    const size = width - inset * 2;
    return {
      position: 'absolute' as const,
      left: inset,
      top: inset,
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: band,
      borderColor: color,
    };
  };

  return (
    <View
      style={{ width, height: width / 2, overflow: 'hidden' }}
      accessible
      accessibilityLabel={`Bifröst: ${lit.filter(Boolean).length} de ${
        lit.length
      } franjas encendidas`}
    >
      {BANDS.map((c, i) => (
        // La franja apagada deja ver su color, para que se intuya el arcoíris por completar.
        <View key={`b${i}`} style={[ring(i, c), { opacity: 0.14 }]} />
      ))}
      {BANDS.map((c, i) => (
        <Animated.View
          key={`l${i}`}
          style={[
            ring(i, c),
            {
              opacity: anims[i],
              transform: [
                {
                  scale: anims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.94, 1],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
      <Text
        style={[
          styles.rune,
          {
            color: t.muted,
            top: width / 2 - width * 0.17,
            fontSize: width * 0.12,
          },
        ]}
      >
        ᚺ
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rune: { position: 'absolute', alignSelf: 'center', fontWeight: '300' },
});
