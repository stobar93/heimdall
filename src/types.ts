export type Schedule = { days: number[]; start: number; end: number };

export type BlockList = {
  id: string;
  name: string;
  apps: string[];
  domains: string[];
  fingerprints: string[];
  schedules: Schedule[];
  locked: boolean;
};

export type Fingerprint = {
  id: string;
  name: string;
  pkg: string;
  activity: string;
  viewIds: string[];
  build: string;
  verified: boolean;
};

export type Config = { lists: BlockList[]; fingerprints: Fingerprint[] };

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
};

export type SaveResult = { appliedNow: boolean; pendingApplyAt: number | null };

export type EmergencyResult =
  | { ok: true; until: number; newPhrase: string }
  | { ok: false; unknownWords: string[] };

export const PROTECTION_LIST_ID = 'heimdall-protection';
