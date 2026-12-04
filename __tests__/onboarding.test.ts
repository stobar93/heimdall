import { buildSteps, nextPending } from '../src/onboarding/steps';
import type { Status } from '../src/types';

const base = {
  hasPhrase: false,
  writeSecureSettings: false,
  accessibility: false,
  deviceAdmin: false,
  batteryUnrestricted: false,
} as Status;

test('seis hitos en orden, cada uno ligado a su permiso', () => {
  const steps = buildSteps({ ...base, accessibility: true }, false);
  expect(steps.map(s => s.id)).toEqual([
    'phrase',
    'secure',
    'accessibility',
    'admin',
    'battery',
    'notifications',
  ]);
  expect(steps.filter(s => s.done).map(s => s.id)).toEqual(['accessibility']);
  expect(steps[1].adb).toContain('dev.tobar.heimdall');
});

test('el siguiente hito pendiente da la vuelta y es -1 al completar', () => {
  const steps = buildSteps({ ...base, hasPhrase: true }, true);
  expect(nextPending(steps)).toBe(1);
  expect(nextPending(steps, 5)).toBe(1);
  const all = buildSteps(
    {
      hasPhrase: true,
      writeSecureSettings: true,
      accessibility: true,
      deviceAdmin: true,
      batteryUnrestricted: true,
    } as Status,
    true,
  );
  expect(nextPending(all)).toBe(-1);
});
