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
      return <Recorder onSaved={route.onSaved} replaceId={route.replaceId} />;
    case 'nextdns':
      return <NextDns />;
    case 'emergency':
      return <Emergency />;
    case 'onboarding':
      return <Onboarding />;
  }
}

const TABS: { id: Tab; label: string; glyph: string }[] = [
  { id: 'today', label: 'Hoy', glyph: '◉' },
  { id: 'sessions', label: 'Sesiones', glyph: '◷' },
  { id: 'lists', label: 'Listas', glyph: '☰' },
  { id: 'settings', label: 'Ajustes', glyph: '⚙' },
];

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
            <Text style={[styles.glyph, { color: on ? t.accent : t.muted }]}>
              {x.glyph}
            </Text>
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
  glyph: { fontSize: 18, lineHeight: 22 },
  tabLabel: { fontSize: 12, marginTop: 2 },
});
