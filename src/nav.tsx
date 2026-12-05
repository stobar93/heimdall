import { createContext, useContext } from 'react';

/** now: una vez desde ya. later: una vez más tarde. recurring: cada semana. */
export type SessionMode = 'now' | 'later' | 'recurring';

/** Las cuatro pestañas de la app. Cada una tiene su propia pila de pantallas. */
export type Tab = 'today' | 'sessions' | 'lists' | 'settings';

export type Route =
  | { name: 'today' }
  | { name: 'lists' }
  | { name: 'settings' }
  | { name: 'list'; id: string | null }
  | { name: 'sessions' }
  | { name: 'session'; id: string | null; mode?: SessionMode }
  | { name: 'fingerprints' }
  | {
      name: 'record';
      onSaved?: (fingerprintId: string) => void;
      replaceId?: string;
      /** Graba la info de Heimdall en Ajustes y la añade a la protección. */
      appInfo?: boolean;
    }
  | { name: 'nextdns' }
  | { name: 'emergency' }
  | { name: 'onboarding' };

export type Nav = {
  push: (r: Route) => void;
  pop: () => void;
  /** Cambia de pestaña y, si se indica, abre una pantalla encima de su raíz. */
  tab: (t: Tab, r?: Route) => void;
};

export const NavCtx = createContext<Nav>({
  push: () => {},
  pop: () => {},
  tab: () => {},
});
export const useNav = () => useContext(NavCtx);
