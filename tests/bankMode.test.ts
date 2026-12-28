jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { ...require('./helpers').shared.kit } }));

import { look } from '../src/controlcenter/Controls';
import type { PhoneState } from '../src/controlcenter/native';
import { DEFAULT_TILES } from '../src/controlcenter/tiles';

test('Bank mode is offered, and lit while the Accessibility switch is off', () => {
  expect(DEFAULT_TILES).toContain('bankMode');
  const tile = (service: boolean) => look('bankMode', { service } as PhoneState, () => '');
  expect(tile(true)).toMatchObject({ name: 'Bank mode', on: false });
  expect(tile(false)).toMatchObject({ on: true, state: 'On · tap to end' });
});
