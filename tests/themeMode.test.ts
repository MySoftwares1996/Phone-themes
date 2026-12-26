const mockSaved: Record<string, string> = {};
let mockDark = true;
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    getSetting: (k: string) => mockSaved[k] ?? null,
    setSetting: (k: string, v: string) => void (mockSaved[k] = v),
    getPhoneStatus: () => ({ darkTheme: mockDark }),
  },
}));
jest.mock('../src/hooks/changeEvents', () => ({ onStatusChanged: (l: () => void) => void ((globalThis as { changed?: () => void }).changed = l) }));

import { isLightScheme, setThemeMode, themeMode } from '../src/pixel/scheme';

test('Light and Dark hold whatever the phone is; Automatic follows it', () => {
  expect([themeMode(), isLightScheme()]).toEqual(['auto', false]);
  setThemeMode('light');
  expect(isLightScheme()).toBe(true);
  expect(mockSaved.themeMode).toBe('light');
  setThemeMode('dark');
  mockDark = false;
  (globalThis as { changed?: () => void }).changed!();
  expect(isLightScheme()).toBe(false);
  setThemeMode('auto');
  expect(isLightScheme()).toBe(true);
});
