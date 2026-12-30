import { phoneRecords } from '../src/controlcenter/Controls';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return require('./helpers').shared.kit;
  },
}));

const notes = (...all: { packageName: string; clearable: boolean }[]) => void ((mockFake.kit as unknown as { getNotifications: () => unknown }).getNotifications = () => all);

test('the phone’s recorder is at work only for as long as its notification cannot be cleared', () => {
  notes({ packageName: 'com.oplus.screenrecorder', clearable: false });
  expect(phoneRecords()).toBe(true);
  // "Recording saved"
  notes({ packageName: 'com.oplus.screenrecorder', clearable: true });
  expect(phoneRecords()).toBe(false);
  notes({ packageName: 'com.whatsapp', clearable: false });
  expect(phoneRecords()).toBe(false);
});
