import type { Status } from '../types';

export const PKG = 'dev.tobar.heimdall';

export type StepId =
  | 'phrase'
  | 'secure'
  | 'accessibility'
  | 'admin'
  | 'battery'
  | 'notifications';

export type Step = {
  id: StepId;
  /** Nombre corto del hito, el que se ve en el puente. */
  milestone: string;
  title: string;
  why: string;
  /** Comando para el PC, si el paso no se puede hacer desde el teléfono. */
  adb?: string;
  done: boolean;
};

/** Los seis hitos del camino al Bifröst, en orden. Cada uno enciende una franja del puente. */
export function buildSteps(status: Status, notifications: boolean): Step[] {
  return [
    {
      id: 'phrase',
      milestone: 'Frase',
      title: 'Tu frase de emergencia',
      why: 'Doce palabras que pausan Heimdall 30 minutos sin conexión. Es la única salida: anótalas en papel, lejos del teléfono.',
      done: status.hasPhrase,
    },
    {
      id: 'secure',
      milestone: 'Ajustes',
      title: 'Permiso para restablecer ajustes',
      why: 'Deja que Heimdall vuelva a encender la accesibilidad si la apagas y que fije la hora y el DNS. Solo se concede desde el PC.',
      adb: `adb shell pm grant ${PKG} android.permission.WRITE_SECURE_SETTINGS`,
      done: status.writeSecureSettings,
    },
    {
      id: 'accessibility',
      milestone: 'Vigilancia',
      title: 'Servicio de accesibilidad',
      why: 'Es la mirada de Heimdall: detecta qué app o pantalla se abre y te devuelve a inicio si está bloqueada. Nunca lee textos.',
      done: status.accessibility,
    },
    {
      id: 'admin',
      milestone: 'Raíces',
      title: 'Administrador de dispositivo',
      why: 'Mientras haya una lista activa, Android no deja desinstalar Heimdall en un impulso. Al activarlo, Heimdall graba la huella de esa pantalla para protegerla.',
      done: status.deviceAdmin && status.adminScreenSaved,
    },
    {
      id: 'battery',
      milestone: 'Vigilia',
      title: 'Batería sin restricciones',
      why: 'Evita que One UI duerma al guardián. Añade también Heimdall a "Apps que nunca se suspenden".',
      done: status.batteryUnrestricted,
    },
    {
      id: 'notifications',
      milestone: 'Cuerno',
      title: 'Notificaciones',
      why: 'El Gjallarhorn: Heimdall te avisa cuando un cambio se aplica o cuando una actualización del sistema toca tus huellas.',
      done: notifications,
    },
  ];
}

/** Índice del primer hito sin completar a partir de `from`, dando la vuelta; -1 si están todos. */
export function nextPending(steps: Step[], from = 0): number {
  for (let k = 0; k < steps.length; k++) {
    const i = (from + k) % steps.length;
    if (!steps[i].done) {
      return i;
    }
  }
  return -1;
}
