import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid } from 'react-native';
import { useData } from '../data';
import { buildSteps, Step } from './steps';

const NOTIF = 'android.permission.POST_NOTIFICATIONS' as const;

/** Estado de los hitos, al día con el módulo nativo y con el permiso de notificaciones. */
export function useSetup(): {
  steps: Step[] | null;
  recheck: () => Promise<void>;
  requestNotifications: () => Promise<void>;
} {
  const { status, refresh } = useData();
  const [notif, setNotif] = useState(false);

  const checkNotif = useCallback(
    () => PermissionsAndroid.check(NOTIF).then(setNotif),
    [],
  );

  useEffect(() => {
    checkNotif();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') {
        checkNotif();
      }
    });
    return () => sub.remove();
  }, [checkNotif]);

  // Cada vez que llega un estado nuevo del módulo nativo, el permiso también se vuelve a mirar.
  useEffect(() => {
    checkNotif();
  }, [status, checkNotif]);

  const recheck = useCallback(async () => {
    await Promise.all([refresh(), checkNotif()]);
  }, [refresh, checkNotif]);

  const requestNotifications = useCallback(async () => {
    await PermissionsAndroid.request(NOTIF);
    await checkNotif();
  }, [checkNotif]);

  return {
    steps: status ? buildSteps(status, notif) : null,
    recheck,
    requestNotifications,
  };
}
