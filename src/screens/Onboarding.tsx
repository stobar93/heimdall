import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useData } from '../data';
import { Heimdall } from '../native';
import { useNav } from '../nav';
import {
  BANDS,
  Bifrost,
  EASE_OUT,
  useReducedMotion,
} from '../onboarding/Bifrost';
import { nextPending, Step } from '../onboarding/steps';
import { useSetup } from '../onboarding/useSetup';
import { Button, Card, Small, useTheme } from '../ui';
import { PhraseWords } from './PhraseWords';

type Stage = 'intro' | 'steps' | 'done';

/** gated: primera configuración, sin salida hasta completarla (no hay nada más que usar). */
export default function Onboarding({ gated = false }: { gated?: boolean }) {
  const t = useTheme();
  const nav = useNav();
  const { width } = useWindowDimensions();
  const { steps, recheck, requestNotifications } = useSetup();
  const { refresh } = useData();
  const [stage, setStage] = useState<Stage | null>(null);
  const [idx, setIdx] = useState(0);
  // Mientras se muestran las palabras, el hito de la frase no cuenta como hecho.
  const [phrase, setPhrase] = useState<string | null>(null);
  const bridgeWidth = Math.min(width - 32, 320);

  const view: Step[] | null = steps
    ? steps.map(s => (s.id === 'phrase' && phrase ? { ...s, done: false } : s))
    : null;

  // Etapa inicial: introducción si no hay nada hecho; si no, el primer hito pendiente.
  useEffect(() => {
    if (!view || stage) {
      return;
    }
    const first = nextPending(view);
    if (first === -1) {
      setStage('done');
    } else {
      setIdx(first);
      setStage(view[0].done ? 'steps' : 'intro');
    }
  }, [view, stage]);

  // Cuando el hito actual se cumple, se enciende su franja y se avanza solo.
  // Solo cuenta el cambio de pendiente a hecho en el mismo hito, no al saltar a uno ya hecho.
  const currentDone = view?.[idx]?.done ?? false;
  const seen = useRef({ idx, done: currentDone });
  useEffect(() => {
    const before = seen.current;
    seen.current = { idx, done: currentDone };
    if (!view || stage !== 'steps') {
      return;
    }
    if (before.idx === idx && !before.done && currentDone) {
      const timer = setTimeout(() => {
        const next = nextPending(view, idx + 1);
        if (next === -1) {
          setStage('done');
        } else {
          setIdx(next);
        }
      }, 900);
      return () => clearTimeout(timer);
    }
    // `view` cambia en cada render; el efecto depende de lo que importa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, currentDone, stage]);

  if (!view || !stage) {
    return <Small>Cargando…</Small>;
  }

  const lit = view.map(s => s.done);
  const doneCount = lit.filter(Boolean).length;

  if (stage === 'done') {
    const enter = async () => {
      await Heimdall.markOnboardingDone().catch(() => {});
      await refresh();
      nav.pop();
    };
    return <Celebration width={bridgeWidth} onEnter={enter} />;
  }

  if (stage === 'intro') {
    return (
      <View>
        <Text style={[styles.kicker, { color: t.muted }]}>Primeros pasos</Text>
        <Text style={[styles.hero, { color: t.text }]}>
          El camino al Bifröst
        </Text>
        <View style={styles.bridge}>
          <Bifrost lit={lit} width={bridgeWidth} />
        </View>
        <Text style={[styles.body, { color: t.text }]}>
          Heimdall vigila el puente arcoíris y no deja pasar a nadie sin
          permiso. Para que vigile tu teléfono, enciende las seis franjas del
          Bifröst: cada una es un hito de la configuración.
        </Text>
        <Small>
          Toma unos cinco minutos. Un hito se hace desde el PC con adb.
          {gated ? ' Hasta completarlos, Heimdall no se puede usar.' : ''}
        </Small>
        <View style={{ height: 16 }} />
        <Button title="Empezar" onPress={() => setStage('steps')} />
        {gated ? null : (
          <Button
            kind="secondary"
            title="Más tarde"
            onPress={() => nav.pop()}
          />
        )}
      </View>
    );
  }

  const step = view[idx];
  const skip = () => {
    const next = nextPending(view, idx + 1);
    if (next === -1) {
      setStage('done');
    } else if (next !== idx) {
      setIdx(next);
    }
  };

  return (
    <View>
      <View style={styles.bridge}>
        <Bifrost lit={lit} width={bridgeWidth} />
      </View>
      <Text style={[styles.progress, { color: t.muted }]}>
        {doneCount} de {view.length} hitos
      </Text>
      <Milestones steps={view} current={idx} onPick={setIdx} />

      <Card style={{ borderColor: BANDS[idx], borderWidth: 1.5 }}>
        <Text style={[styles.stepNo, { color: BANDS[idx] }]}>
          Hito {idx + 1} · {step.milestone}
        </Text>
        <Text style={[styles.stepTitle, { color: t.text }]}>{step.title}</Text>
        <Text style={[styles.body, { color: t.muted }]}>{step.why}</Text>
        {step.done ? (
          <Text style={[styles.done, { color: t.ok }]}>✓ Hito cumplido</Text>
        ) : (
          <StepAction
            step={step}
            phrase={phrase}
            setPhrase={setPhrase}
            recheck={recheck}
            requestNotifications={requestNotifications}
          />
        )}
      </Card>

      <View style={styles.footer}>
        <View style={styles.footerBtn}>
          <Button
            kind="secondary"
            title="Atrás"
            disabled={idx === 0}
            onPress={() => setIdx(i => Math.max(0, i - 1))}
          />
        </View>
        <View style={styles.footerBtn}>
          <Button
            kind="secondary"
            title={step.done ? 'Siguiente' : 'Saltar por ahora'}
            onPress={skip}
          />
        </View>
      </View>
      {gated ? null : (
        <Button kind="secondary" title="Volver" onPress={() => nav.pop()} />
      )}
    </View>
  );
}

function Milestones({
  steps,
  current,
  onPick,
}: {
  steps: Step[];
  current: number;
  onPick: (i: number) => void;
}) {
  const t = useTheme();
  return (
    <View style={styles.milestones}>
      {steps.map((s, i) => (
        <Pressable
          key={s.id}
          onPress={() => onPick(i)}
          accessibilityRole="button"
          accessibilityLabel={`Hito ${i + 1}, ${s.milestone}${
            s.done ? ', cumplido' : ''
          }`}
          style={styles.milestone}
        >
          <View
            style={[
              styles.dot,
              {
                backgroundColor: s.done ? BANDS[i] : 'transparent',
                borderColor: i === current || s.done ? BANDS[i] : t.border,
                transform: [{ scale: i === current ? 1.25 : 1 }],
              },
            ]}
          />
          <Text
            numberOfLines={1}
            style={{
              fontSize: 11,
              color: i === current ? t.text : t.muted,
              fontWeight: i === current ? '700' : '400',
            }}
          >
            {s.milestone}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function StepAction({
  step,
  phrase,
  setPhrase,
  recheck,
  requestNotifications,
}: {
  step: Step;
  phrase: string | null;
  setPhrase: (p: string | null) => void;
  recheck: () => Promise<void>;
  requestNotifications: () => Promise<void>;
}) {
  const t = useTheme();
  const fail = (e: unknown) =>
    Alert.alert('No se pudo', String((e as Error)?.message ?? e));

  if (step.adb) {
    return (
      <View>
        <Small>En el PC, con el teléfono conectado por USB:</Small>
        <Text
          selectable
          style={[styles.code, { color: t.text, backgroundColor: t.chip }]}
        >
          {step.adb}
        </Text>
        <Button
          title="Ya lo ejecuté, comprobar"
          onPress={() => recheck().catch(fail)}
        />
      </View>
    );
  }
  switch (step.id) {
    case 'phrase':
      return phrase ? (
        <View>
          <View style={[styles.words, { backgroundColor: t.chip }]}>
            <PhraseWords phrase={phrase} />
          </View>
          <Small>No se volverá a mostrar.</Small>
          <Button
            title="Ya la anoté"
            onPress={() => {
              setPhrase(null);
              recheck().catch(fail);
            }}
          />
        </View>
      ) : (
        <Button
          title="Generar frase"
          onPress={() => Heimdall.createPhrase().then(setPhrase).catch(fail)}
        />
      );
    case 'accessibility':
      return (
        <View>
          <Small>
            Ajustes › Accesibilidad › Aplicaciones instaladas › Heimdall. Vuelve
            aquí al terminar.
          </Small>
          <Button
            title="Abrir accesibilidad"
            onPress={() => Heimdall.openAccessibilitySettings().catch(fail)}
          />
        </View>
      );
    case 'admin':
      return <AdminAction recheck={recheck} />;
    case 'battery':
      return (
        <Button
          title="Abrir ajustes de batería"
          onPress={() => Heimdall.openBatterySettings().catch(fail)}
        />
      );
    case 'notifications':
      return (
        <Button
          title="Permitir notificaciones"
          onPress={() => requestNotifications().catch(fail)}
        />
      );
  }
  return null;
}

/**
 * Activa a Heimdall como administrador desde el teléfono. Mientras la pantalla de Android está
 * abierta, el servicio de accesibilidad graba su huella; solo se guarda si la activación funciona.
 */
function AdminAction({ recheck }: { recheck: () => Promise<void> }) {
  const t = useTheme();
  const { status } = useData();
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!waiting) {
      return;
    }
    const sub = AppState.addEventListener('change', st => {
      if (st !== 'active') {
        return;
      }
      setWaiting(false);
      Heimdall.endAdminSetup()
        .catch(() => {})
        .finally(() => {
          recheck();
          // El aviso de Android puede llegar justo después de volver.
          setTimeout(() => recheck().catch(() => {}), 1500);
        });
    });
    return () => sub.remove();
  }, [waiting, recheck]);

  const go = (reactivate: boolean) => {
    setWaiting(true);
    Heimdall.activateAdmin(reactivate).catch(e => {
      setWaiting(false);
      Alert.alert('No se pudo', String((e as Error)?.message ?? e));
    });
  };

  if (!status?.accessibility) {
    return (
      <Small color={t.warn}>
        Primero enciende el servicio de accesibilidad (hito Vigilancia): es el
        que graba la pantalla de administradores.
      </Small>
    );
  }
  if (status.deviceAdmin) {
    return (
      <View>
        <Small>
          Heimdall ya es administrador, pero falta la huella de esa pantalla.
          Para grabarla, quita el administrador y vuelve a activarlo.
        </Small>
        {status.protectionActive ? (
          <Small color={t.warn}>
            Hay una lista activa: podrás hacerlo cuando no haya ninguna.
          </Small>
        ) : null}
        <Button
          title="Quitar y volver a activar"
          disabled={status.protectionActive}
          onPress={() => go(true)}
        />
      </View>
    );
  }
  return (
    <View>
      <Small>
        Se abrirá la pantalla de Android. Toca «Activar» y vuelve aquí: Heimdall
        guardará la huella de esa pantalla solo si la activación funciona.
      </Small>
      <Button title="Activar administrador" onPress={() => go(false)} />
    </View>
  );
}

/** La recompensa: el Bifröst se enciende franja a franja, titilan las estrellas y aparece el mensaje. */
function Celebration({
  width,
  onEnter,
}: {
  width: number;
  onEnter: () => void;
}) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const [ended, setEnded] = useState(false);
  const reveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!ended) {
      return;
    }
    Animated.timing(reveal, {
      toValue: 1,
      duration: reduced ? 0 : 320,
      easing: EASE_OUT,
      useNativeDriver: true,
    }).start();
  }, [ended, reduced, reveal]);

  return (
    <View style={{ alignItems: 'center', paddingTop: 40 }}>
      <View style={{ marginBottom: 24 }}>
        <Bifrost
          lit={BANDS.map(() => true)}
          width={width}
          sequence
          onSequenceEnd={() => setEnded(true)}
        />
        {ended ? <Stars width={width} reduced={reduced} /> : null}
      </View>
      <Animated.View
        style={{
          opacity: reveal,
          transform: [
            {
              translateY: reveal.interpolate({
                inputRange: [0, 1],
                outputRange: [8, 0],
              }),
            },
          ],
          alignSelf: 'stretch',
        }}
      >
        <Text style={[styles.hero, styles.center, { color: t.text }]}>
          El Bifröst está encendido
        </Text>
        <Text style={[styles.body, styles.center, { color: t.muted }]}>
          Los seis hitos están cumplidos. Heimdall ya vigila el puente: crea tu
          primera lista para decidir qué no pasa.
        </Text>
        <Button title="Entrar a Heimdall" onPress={onEnter} />
      </Animated.View>
    </View>
  );
}

// Fuera del arco, para que titilen sobre el cielo y no sobre las franjas.
const STARS = [
  [0.03, 0.42],
  [0.08, 0.12],
  [0.2, -0.04],
  [0.5, -0.12],
  [0.8, -0.04],
  [0.92, 0.12],
  [0.97, 0.42],
];

function Stars({ width, reduced }: { width: number; reduced: boolean }) {
  const t = useTheme();
  const anims = useRef(STARS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (reduced) {
      anims.forEach(a => a.setValue(0.8));
      return;
    }
    const loops = anims.map((a, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 180),
          Animated.timing(a, {
            toValue: 1,
            duration: 700,
            easing: EASE_OUT,
            useNativeDriver: true,
          }),
          Animated.timing(a, {
            toValue: 0.25,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [anims, reduced]);

  return (
    <>
      {STARS.map(([x, y], i) => (
        <Animated.Text
          key={i}
          style={{
            position: 'absolute',
            left: x * width - 6,
            top: y * width * 0.5,
            fontSize: i % 2 ? 10 : 14,
            color: t.warn,
            opacity: anims[i],
            transform: [
              {
                scale: anims[i].interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.9, 1],
                }),
              },
            ],
          }}
        >
          ✦
        </Animated.Text>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 13, fontWeight: '600', marginTop: 8 },
  hero: {
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  body: { fontSize: 15, lineHeight: 22, marginBottom: 12 },
  center: { textAlign: 'center' },
  bridge: { alignItems: 'center', marginVertical: 16 },
  progress: { textAlign: 'center', fontSize: 13, marginBottom: 8 },
  milestones: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  milestone: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    marginBottom: 6,
  },
  stepNo: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  stepTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  done: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  code: {
    fontFamily: 'monospace',
    fontSize: 13,
    padding: 10,
    borderRadius: 8,
    marginVertical: 8,
  },
  words: { borderRadius: 10, padding: 12, marginBottom: 8 },
  footer: { flexDirection: 'row', gap: 8, marginTop: 4 },
  footerBtn: { flex: 1 },
});
