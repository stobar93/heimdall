import { createContext, useContext } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'list'; id: string | null }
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
