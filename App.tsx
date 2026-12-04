import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DataProvider } from './src/data';
import { NavCtx, Route } from './src/nav';
import { ThemeProvider, useTheme } from './src/ui';
import Home from './src/screens/Home';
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
    case 'home':
      return <Home />;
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

function Shell() {
  const t = useTheme();
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const push = useCallback((r: Route) => setStack(st => [...st, r]), []);
  const pop = useCallback(
    () => setStack(st => (st.length > 1 ? st.slice(0, -1) : st)),
    [],
  );
  const nav = useMemo(() => ({ push, pop }), [push, pop]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        pop();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, pop]);

  return (
    <NavCtx.Provider value={nav}>
      <StatusBar
        barStyle={t.bg === '#0f1115' ? 'light-content' : 'dark-content'}
      />
      <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]}>
        {stack.map((r, i) => (
          // Las pantallas de abajo se conservan montadas para no perder borradores.
          <View
            key={i}
            style={[styles.fill, i === stack.length - 1 ? null : styles.hidden]}
          >
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
            >
              <Screen route={r} />
            </ScrollView>
          </View>
        ))}
      </SafeAreaView>
    </NavCtx.Provider>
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
});
