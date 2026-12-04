import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { Heimdall } from './native';
import type { Config, Status } from './types';

type Data = {
  status: Status | null;
  config: Config | null;
  pending: { applyAt: number; config: Config } | null;
  error: string | null;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Data>({
  status: null,
  config: null,
  pending: null,
  error: null,
  refresh: async () => {},
});
export const useData = () => useContext(Ctx);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [pending, setPending] = useState<Data['pending']>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [st, cfg, p] = await Promise.all([
        Heimdall.status(),
        Heimdall.config(),
        Heimdall.pending(),
      ]);
      setStatus(st);
      setConfig(cfg);
      setPending(p);
      setError(null);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') {
        refresh();
      }
    });
    const timer = setInterval(refresh, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh]);

  return (
    <Ctx.Provider value={{ status, config, pending, error, refresh }}>
      {children}
    </Ctx.Provider>
  );
}
