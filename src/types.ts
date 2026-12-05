export type Schedule = { days: number[]; start: number; end: number };

export type BlockList = {
  id: string;
  name: string;
  apps: string[];
  domains: string[];
  fingerprints: string[];
};

/**
 * Sesión: activa listas de la biblioteca durante una ventana.
 * once: una sola vez, de start a end (epoch ms). recurring: cada semana según schedules.
 */
export type Session = {
  id: string;
  name: string;
  listIds: string[];
  kind: 'once' | 'recurring';
  schedules: Schedule[];
  start: number;
  end: number;
};

export type Fingerprint = {
  id: string;
  name: string;
  pkg: string;
  activity: string;
  viewIds: string[];
  build: string;
  verified: boolean;
  /** Texto exacto de un encabezado que también debe aparecer (p. ej. el nombre de la app en su info). */
  header?: string;
};

/** protection: huellas que protegen a Heimdall. No es una lista: rigen mientras haya alguna lista activa. */
export type Config = {
  lists: BlockList[];
  fingerprints: Fingerprint[];
  protection: string[];
  sessions: Session[];
};

export type Status = {
  now: number;
  accessibility: boolean;
  writeSecureSettings: boolean;
  deviceAdmin: boolean;
  batteryUnrestricted: boolean;
  maintenanceUntil: number;
  freezeUntil: number;
  inMaintenance: boolean;
  frozen: boolean;
  activeListIds: string[];
  activeSessionIds: string[];
  /** Hay alguna lista activa: las protecciones de Heimdall rigen. */
  protectionActive: boolean;
  /** La huella de la pantalla de administradores ya está guardada. */
  adminScreenSaved: boolean;
  /** Los primeros pasos se completaron al menos una vez. */
  onboardingDone: boolean;
  pendingApplyAt: number | null;
  needsVerification: boolean;
  missingFingerprints: string[];
  hasPhrase: boolean;
  nextdnsConfigured: boolean;
  nextdnsProfiles: number;
  nextdnsSyncNeeded: boolean;
  nextdnsLastError: string;
  nextdnsLastSync: number;
  dnsHost: string;
  build: string;
};

export type InstalledApp = { pkg: string; label: string };

export type Capture = {
  pkg: string;
  appLabel: string;
  activity: string;
  viewIds: string[];
  generic: boolean;
  /** Textos que no están dentro de nada tocable: candidatos a encabezado. */
  headers: string[];
};

export type SaveResult = { appliedNow: boolean; pendingApplyAt: number | null };

export type EmergencyResult =
  | { ok: true; until: number; newPhrase: string }
  | { ok: false; unknownWords: string[] };
