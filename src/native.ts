import { NativeModules } from 'react-native';
import type {
  Capture,
  Config,
  EmergencyResult,
  InstalledApp,
  SaveResult,
  Status,
} from './types';

type Raw = {
  getStatus(): Promise<string>;
  getConfig(): Promise<string>;
  getPending(): Promise<string | null>;
  saveConfig(json: string): Promise<string>;
  cancelPending(): Promise<boolean>;
  getInstalledApps(): Promise<string>;
  startRecording(pkg: string): Promise<boolean>;
  startRecordingAppInfo(): Promise<boolean>;
  stopRecording(): Promise<string>;
  getCaptures(): Promise<string>;
  addFingerprint(
    name: string,
    pkg: string,
    activity: string,
    viewIdsJson: string,
    header: string,
    listIdsJson: string,
  ): Promise<string>;
  verifyFingerprint(id: string): Promise<boolean>;
  setNextDnsApiKey(key: string): Promise<boolean>;
  syncNow(): Promise<string | null>;
  createPhrase(): Promise<string>;
  enterEmergency(phrase: string): Promise<string>;
  endMaintenance(): Promise<boolean>;
  removeAdmin(): Promise<boolean>;
  activateAdmin(reactivate: boolean): Promise<boolean>;
  endAdminSetup(): Promise<boolean>;
  markOnboardingDone(): Promise<boolean>;
  openBatterySettings(): Promise<boolean>;
  openAccessibilitySettings(): Promise<boolean>;
};

const raw: Raw = NativeModules.Heimdall;

/** Acceso tipado al módulo nativo. Las reglas viven en Kotlin; aquí solo se traduce JSON. */
export const Heimdall = {
  status: async (): Promise<Status> => JSON.parse(await raw.getStatus()),
  config: async (): Promise<Config> => JSON.parse(await raw.getConfig()),
  pending: async (): Promise<{ applyAt: number; config: Config } | null> => {
    const p = await raw.getPending();
    return p ? JSON.parse(p) : null;
  },
  save: async (cfg: Config): Promise<SaveResult> =>
    JSON.parse(await raw.saveConfig(JSON.stringify(cfg))),
  cancelPending: () => raw.cancelPending(),
  installedApps: async (): Promise<InstalledApp[]> =>
    JSON.parse(await raw.getInstalledApps()),
  startRecording: (pkg: string) => raw.startRecording(pkg),
  startRecordingAppInfo: () => raw.startRecordingAppInfo(),
  stopRecording: async (): Promise<Capture[]> =>
    JSON.parse(await raw.stopRecording()),
  captures: async (): Promise<Capture[]> => JSON.parse(await raw.getCaptures()),
  addFingerprint: (
    name: string,
    c: Capture,
    useViewIds: boolean,
    header: string | null = null,
    listIds: string[] = [],
  ) =>
    raw.addFingerprint(
      name,
      c.pkg,
      c.activity,
      JSON.stringify(useViewIds ? c.viewIds : []),
      header ?? '',
      JSON.stringify(listIds),
    ),
  verifyFingerprint: (id: string) => raw.verifyFingerprint(id),
  setNextDnsApiKey: (key: string) => raw.setNextDnsApiKey(key),
  syncNow: () => raw.syncNow(),
  createPhrase: () => raw.createPhrase(),
  enterEmergency: async (phrase: string): Promise<EmergencyResult> =>
    JSON.parse(await raw.enterEmergency(phrase)),
  endMaintenance: () => raw.endMaintenance(),
  removeAdmin: () => raw.removeAdmin(),
  activateAdmin: (reactivate = false) => raw.activateAdmin(reactivate),
  endAdminSetup: () => raw.endAdminSetup(),
  markOnboardingDone: () => raw.markOnboardingDone(),
  openBatterySettings: () => raw.openBatterySettings(),
  openAccessibilitySettings: () => raw.openAccessibilitySettings(),
};
