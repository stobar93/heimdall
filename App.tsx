import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DataProvider, useData } from './src/data';
import { NavCtx, Route, Tab } from './src/nav';
import { Button, Card, Label, Small, ThemeProvider, useTheme } from './src/ui';
import Today from './src/screens/Today';
import Lists from './src/screens/Lists';
import Settings from './src/screens/Settings';
import ListEditor from './src/screens/ListEditor';
import Fingerprints from './src/screens/Fingerprints';
import Recorder from './src/screens/Recorder';
import NextDns from './src/screens/NextDns';
import Emergency from './src/screens/Emergency';
import Onboarding from './src/screens/Onboarding';
import Sessions from './src/screens/Sessions';
import SessionEditor from './src/screens/SessionEditor';

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'today':
      return <Today />;
    case 'lists':
      return <Lists />;
    case 'settings':
      return <Settings />;
    case 'list':
      return <ListEditor id={route.id} />;
    case 'sessions':
      return <Sessions />;
    case 'session':
      return <SessionEditor id={route.id} mode={route.mode} />;
    case 'fingerprints':
      return <Fingerprints />;
    case 'record':
      return (
        <Recorder
          onSaved={route.onSaved}
          replaceId={route.replaceId}
          appInfo={route.appInfo}
        />
      );
    case 'nextdns':
      return <NextDns />;
    case 'emergency':
      return <Emergency />;
    case 'onboarding':
      return <Onboarding />;
  }
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Hoy' },
  { id: 'sessions', label: 'Sesiones' },
  { id: 'lists', label: 'Listas' },
  { id: 'settings', label: 'Ajustes' },
];

/**
 * Íconos dibujados con vistas, todos en la misma caja de 22 × 22: los caracteres Unicode
 * caen en fuentes distintas según el teléfono y se ven de tamaños diferentes.
 */
function TabIcon({ id, color }: { id: Tab; color: string }) {
  switch (id) {
    case 'today':
      // Sol: anillo con el centro lleno.
      return (
        <View style={icon.box}>
          <View style={[icon.ring, { borderColor: color }]}>
            <View style={[icon.dot, { backgroundColor: color }]} />
          </View>
        </View>
      );
    case 'sessions':
      // Reloj: anillo con dos manecillas.
      return (
        <View style={icon.box}>
          <View style={[icon.ring, { borderColor: color }]}>
            <View style={[icon.hourHand, { backgroundColor: color }]} />
            <View style={[icon.minuteHand, { backgroundColor: color }]} />
          </View>
        </View>
      );
    case 'lists':
      // Lista: tres renglones con viñeta.
      return (
        <View style={[icon.box, icon.rows]}>
          {[0, 1, 2].map(i => (
            <View key={i} style={icon.row}>
              <View style={[icon.bullet, { backgroundColor: color }]} />
              <View style={[icon.line, { backgroundColor: color }]} />
            </View>
          ))}
        </View>
      );
    case 'settings':
      // Ajustes: tres deslizadores con su perilla.
      return (
        <View style={[icon.box, icon.rows]}>
          {[5, 13, 8].map((x, i) => (
            <View key={i} style={icon.slider}>
              <View style={[icon.track, { backgroundColor: color }]} />
              <View style={[icon.knob, { left: x, backgroundColor: color }]} />
            </View>
          ))}
        </View>
      );
  }
}

const ROOT: Record<Tab, Route> = {
  today: { name: 'today' },
  sessions: { name: 'sessions' },
  lists: { name: 'lists' },
  settings: { name: 'settings' },
};

const initialStacks = (): Record<Tab, Route[]> => ({
  today: [ROOT.today],
  sessions: [ROOT.sessions],
  lists: [ROOT.lists],
  settings: [ROOT.settings],
});

/** Una pila de pantallas: las de abajo se conservan montadas para no perder borradores. */
function Stack({ routes, visible }: { routes: Route[]; visible: boolean }) {
  return (
    <>
      {routes.map((r, i) => (
        <View
          key={i}
          style={[
            styles.fill,
            visible && i === routes.length - 1 ? null : styles.hidden,
          ]}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Screen route={r} />
          </ScrollView>
        </View>
      ))}
    </>
  );
}

function TabBar({
  current,
  onPick,
}: {
  current: Tab;
  onPick: (t: Tab) => void;
}) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.tabBar,
        { backgroundColor: t.card, borderTopColor: t.border },
      ]}
      accessibilityRole="tablist"
    >
      {TABS.map(x => {
        const on = x.id === current;
        return (
          <Pressable
            key={x.id}
            onPress={() => onPick(x.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={x.label}
            style={styles.tab}
          >
            <TabIcon id={x.id} color={on ? t.accent : t.muted} />
            <Text
              style={[
                styles.tabLabel,
                {
                  color: on ? t.accent : t.muted,
                  fontWeight: on ? '700' : '500',
                },
              ]}
            >
              {x.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Hasta completar los primeros pasos por primera vez, la app solo muestra el camino al Bifröst. */
function FirstSteps() {
  const nav = useMemo(
    () => ({ push: () => {}, pop: () => {}, tab: () => {} }),
    [],
  );
  return (
    <NavCtx.Provider value={nav}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Onboarding gated />
      </ScrollView>
    </NavCtx.Provider>
  );
}

function Tabs() {
  const [tab, setTab] = useState<Tab>('today');
  const [stacks, setStacks] = useState(initialStacks);

  const push = useCallback(
    (r: Route) => setStacks(st => ({ ...st, [tab]: [...st[tab], r] })),
    [tab],
  );
  const pop = useCallback(
    () =>
      setStacks(st =>
        st[tab].length > 1 ? { ...st, [tab]: st[tab].slice(0, -1) } : st,
      ),
    [tab],
  );
  const goTab = useCallback((t: Tab, r?: Route) => {
    setTab(t);
    if (r) {
      setStacks(st => ({ ...st, [t]: [ROOT[t], r] }));
    }
  }, []);
  const pick = useCallback(
    (t: Tab) => {
      // Tocar la pestaña en la que ya estás vuelve a su raíz.
      if (t === tab) {
        setStacks(st => ({ ...st, [t]: [ROOT[t]] }));
      } else {
        setTab(t);
      }
    },
    [tab],
  );
  const nav = useMemo(() => ({ push, pop, tab: goTab }), [push, pop, goTab]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stacks[tab].length > 1) {
        pop();
        return true;
      }
      if (tab !== 'today') {
        setTab('today');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stacks, tab, pop]);

  return (
    <NavCtx.Provider value={nav}>
      <View style={styles.fill}>
        {TABS.map(x => (
          <Stack key={x.id} routes={stacks[x.id]} visible={x.id === tab} />
        ))}
      </View>
      <TabBar current={tab} onPick={pick} />
    </NavCtx.Provider>
  );
}

function Shell() {
  const t = useTheme();
  const { status, error, refresh } = useData();

  let body: React.ReactNode;
  if (!status) {
    body = (
      <View style={styles.content}>
        {error ? (
          <Card>
            <Label>No se pudo leer el estado</Label>
            <Small color={t.danger}>{error}</Small>
            <Button title="Reintentar" onPress={refresh} />
          </Card>
        ) : (
          <Small>Cargando…</Small>
        )}
      </View>
    );
  } else if (!status.onboardingDone) {
    body = <FirstSteps />;
  } else {
    body = <Tabs />;
  }

  return (
    <>
      <StatusBar
        barStyle={t.bg === '#0f1115' ? 'light-content' : 'dark-content'}
      />
      <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]}>
        {body}
      </SafeAreaView>
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DataProvider>
          <Shell />
        </DataProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  content: { padding: 16, paddingBottom: 48 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: 4,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, minHeight: 56 },
  tabLabel: { fontSize: 12, marginTop: 2 },
});

const icon = StyleSheet.create({
  box: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hourHand: {
    position: 'absolute',
    width: 2,
    height: 6,
    borderRadius: 1,
    left: 7,
    top: 2,
  },
  minuteHand: {
    position: 'absolute',
    width: 6,
    height: 2,
    borderRadius: 1,
    left: 7,
    top: 7,
  },
  rows: { justifyContent: 'space-between', paddingVertical: 3 },
  row: { flexDirection: 'row', alignItems: 'center', width: 20 },
  bullet: { width: 3, height: 3, borderRadius: 1.5, marginRight: 3 },
  line: { flex: 1, height: 2, borderRadius: 1 },
  slider: { width: 20, height: 4, justifyContent: 'center' },
  track: { height: 2, borderRadius: 1 },
  knob: { position: 'absolute', width: 4, height: 4, borderRadius: 2, top: 0 },
});
