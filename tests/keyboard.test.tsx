// The keyboard's switch and page in Settings. The keys themselves are Kotlin (modules/keyboard).
const mockKept = new Map<string, unknown>();
const mockKeys = { state: 'off' as string, options: '{}', calls: [] as unknown[][], inUse: 'other/.Keys', service: true };
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: (name: string) =>
    name !== 'Keyboard' ? null : {
      id: () => 'ours/.Keys', state: () => mockKeys.state, options: () => mockKeys.options,
      openList: () => void mockKeys.calls.push(['list']), choose: () => void mockKeys.calls.push(['choose']), forget: () => void mockKeys.calls.push(['forget']),
      setFlag: (k: string, on: boolean) => void mockKeys.calls.push([k, on]), setWord: (k: string, v: string) => void mockKeys.calls.push([k, v]),
    },
}));
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { keyboardInUse: () => mockKeys.inUse, putKeyboard: (id: string) => mockKeys.service && (mockKeys.calls.push(['use', id]), (mockKeys.inUse = id), true) } }));
jest.mock('../src/settings/kept', () => ({ readKept: (k: string) => mockKept.get(k) ?? null, setKept: (k: string, v: unknown) => void mockKept.set(k, v) }));

import { readKeyboard, saveKeyboard, turnOff, turnOn, USUAL } from '../src/keyboard';

beforeEach(() => { mockKept.clear(); Object.assign(mockKeys, { state: 'off', options: '{}', calls: [], inUse: 'other/.Keys', service: true }); });

test('one tap with the launcher’s service on, and the keyboard of before comes back', () => {
  expect(turnOn()).toBe('done');
  expect(turnOn()).toBe('done');
  expect(turnOff()).toBe('done');
  expect(mockKeys.calls).toEqual([['use', 'ours/.Keys'], ['use', 'ours/.Keys'], ['use', 'other/.Keys']]);
});

test('without the service Android asks: first its list, then its question', () => {
  mockKeys.service = false;
  expect(turnOn()).toBe('asked');
  mockKeys.state = 'on';
  expect(turnOn()).toBe('asked');
  expect(turnOff()).toBe('asked');
  expect(mockKeys.calls).toEqual([['list'], ['choose'], ['choose']]);
});

test('what is saved is read back; nonsense falls back to the usual', () => {
  saveKeyboard({ sound: true, languages: ['en', 'te'], size: 'large' });
  expect(mockKeys.calls).toEqual([['sound', true], ['languages', 'en,te'], ['size', 'large']]);
  mockKeys.options = JSON.stringify({ sound: true, languages: 'te,xx', feel: 7 });
  expect(readKeyboard()).toEqual({ ...USUAL, sound: true, languages: ['te'] });
  mockKeys.options = '{broken';
  expect(readKeyboard()).toEqual(USUAL);
});

test('screenshots: the usual is on, and off is kept', () => {
  expect(readKeyboard().shots).toBe(true);
  mockKeys.options = JSON.stringify({ shots: false });
  expect(readKeyboard().shots).toBe(false);
});
