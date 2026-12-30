import { look } from '../src/controlcenter/Controls';
import type { PhoneState } from '../src/controlcenter/native';

const stand = (more: Partial<PhoneState>) => look('record', { recording: false, canRecord: true, ...more } as PhoneState, () => '');

test('the button is lit while anything records the screen, and says what a press does', () => {
  expect(stand({})).toMatchObject({ on: false, state: 'Press' });
  expect(stand({ record: false })).toMatchObject({ on: false });
  expect(stand({ record: true })).toMatchObject({ on: true, state: 'Recording · tap to stop' });
  // This app's own, in an app that does not tell of the phone's.
  expect(stand({ recording: true })).toMatchObject({ on: true });
});

test('every switch shows how it stands, and none makes one up where the phone does not tell', () => {
  const at = (id: string, more: object) => look(id, more as PhoneState, () => '');
  for (const id of ['wifi', 'mobileData', 'airplane', 'hotspot', 'location', 'nfc', 'bluetooth', 'nightLight', 'cast', 'batterySaver', 'darkMode', 'vpn']) {
    expect([id, at(id, { [id]: true }).on]).toEqual([id, true]);
    expect([id, at(id, { [id]: false }).on]).toEqual([id, false]);
  }
  expect(at('nightLight', { nightLight: null })).toMatchObject({ on: false, state: 'Tap to switch' });
});
