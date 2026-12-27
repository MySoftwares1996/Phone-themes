import { readFileSync } from 'fs';

// The button's two taps, held to the code: one native call each way, and Settings when Android will not allow it.
const controls = readFileSync('src/controlcenter/Controls.tsx', 'utf8');
const tap = controls.slice(controls.indexOf("case 'bankMode': {"), controls.indexOf("case 'scanPhonePe':"));

test('Bank mode is a direct on and off, with the automatic setup only extra', () => {
  expect(tap).not.toContain('isBankAuto');
  expect(tap).toContain('turnOffLockService');
  expect(tap).toContain('turnOnLockService');
  expect(tap).toContain('openLockServiceSettings');
});
