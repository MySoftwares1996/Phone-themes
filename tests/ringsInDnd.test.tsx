// "Ring" stays "Ring" while Do not disturb is on: Android calls the phone silent then, however it is set to ring.
import { act, create } from 'react-test-renderer';

import { readPhone, setRings, usePhoneState } from '../src/controlcenter/phoneState';

const mockState = { ringer: 0, dnd: false };
jest.mock('../src/controlcenter/native', () => ({ controlCenter: { getState: () => ({ ...mockState }) } }));

test('the ring mode is shown as it was before Do not disturb', async () => {
  let shown: number | undefined;
  const Reads = () => {
    shown = usePhoneState()?.ringer;
    return null;
  };
  await act(async () => void create(<Reads />));
  const seen = async (ringer: number, dnd: boolean) => {
    Object.assign(mockState, { ringer, dnd });
    await act(async () => readPhone());
    return shown;
  };
  expect(await seen(0, false)).toBe(0);
  expect(await seen(2, true)).toBe(0);
  expect(await seen(1, false)).toBe(1);
  expect(await seen(2, true)).toBe(1);
  // Pressed on to silent meanwhile: that is what it is.
  setRings(2);
  expect(await seen(2, true)).toBe(2);
  // Off again: whatever the phone says.
  expect(await seen(2, false)).toBe(2);
  expect(await seen(0, false)).toBe(0);
});
