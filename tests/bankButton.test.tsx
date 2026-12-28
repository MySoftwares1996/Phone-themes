import { readFileSync } from 'fs';

// The button's two taps, held to the code: the switch goes off from here, and on again on Android's own page.
const controls = readFileSync('src/controlcenter/Controls.tsx', 'utf8');
const tap = controls.slice(controls.indexOf("case 'bankMode': {"), controls.indexOf("case 'scanPhonePe':"));

test('Bank mode is a plain on and off, with no automatic setup', () => {
  expect(tap).not.toContain('isBankAuto');
  expect(tap).toContain('turnOffLockService');
  expect(tap).not.toContain('turnOnLockService');
  expect(tap).toContain('openLockServiceSettings');
});
