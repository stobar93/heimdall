import { createContext, useContext } from 'react';

/** now: una vez desde ya. later: una vez más tarde. recurring: cada semana. */
export type SessionMode = 'now' | 'later' | 'recurring';

export type Route =
  | { name: 'home' }
  | { name: 'list'; id: string | null }
  | { name: 'sessions' }
  | { name: 'session'; id: string | null; mode?: SessionMode }
  | { name: 'fingerprints' }
  | {
      name: 'record';
      onSaved?: (fingerprintId: string) => void;
      replaceId?: string;
    }
  | { name: 'nextdns' }
  | { name: 'emergency' }
  | { name: 'onboarding' };

export type Nav = { push: (r: Route) => void; pop: () => void };

export const NavCtx = createContext<Nav>({ push: () => {}, pop: () => {} });
export const useNav = () => useContext(NavCtx);
