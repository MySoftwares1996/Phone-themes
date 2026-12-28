import { LauncherKit } from '../modules/launcher-kit';
import { canUsePhoto, pickPhoto } from '../src/photoWallpaper';

const mockPick = jest.fn<Promise<{ uri: string }>, []>();
const mockCopy = jest.fn(async (_: { from: string; to: string }) => {});
const mockDelete = jest.fn(async (_uri: string) => {});
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: {} }));
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'FileSystem' ? { pickFileAsync: mockPick } : { documentDirectory: 'file:///app/', copyAsync: mockCopy, deleteAsync: mockDelete },
}));

test('the chosen photo is copied into the app and the one before is removed', async () => {
  expect(canUsePhoto()).toBe(true);
  mockPick.mockResolvedValueOnce({ uri: 'content://photos/1' });
  const { home: to } = (await pickPhoto('home', 'file:///app/wallpaper-old'))!;
  expect(to).toMatch(/^file:\/\/\/app\/wallpaper-\d+$/);
  expect(mockCopy).toHaveBeenCalledWith({ from: 'content://photos/1', to });
  expect(mockDelete).toHaveBeenCalledWith('file:///app/wallpaper-old', { idempotent: true });
});

test('closing the picker changes nothing, and a real failure is reported', async () => {
  mockPick.mockRejectedValueOnce(new Error('The file picker was cancelled by the user'));
  expect(await pickPhoto('home', '')).toBeNull();
  mockPick.mockRejectedValueOnce(new Error('No activity found'));
  await expect(pickPhoto('home', '')).rejects.toThrow('No activity found');
});

test('with the lock screen’s picker, the lock screen photo is kept safe first', async () => {
  const saved: Record<string, string> = { lockStyle: JSON.stringify({ version: 5, wallpaper: 'photo', photo: 'file:///app/lock_photo_1.jpg' }) };
  Object.assign(LauncherKit as object, {
    getSetting: (k: string) => saved[k] ?? null,
    setSetting: (k: string, v: string) => void (saved[k] = v),
    pickLockPhotoAsync: async () => 'file:///app/lock_photo_2.jpg',
  });
  const { home: to } = (await pickPhoto('home', ''))!;
  expect(mockCopy).toHaveBeenCalledWith({ from: 'file:///app/lock_photo_1.jpg', to: expect.stringMatching(/kept_\d+\.jpg$/) });
  expect(mockCopy).toHaveBeenLastCalledWith({ from: 'file:///app/lock_photo_2.jpg', to });
  expect(JSON.parse(saved.lockStyle).photo).toMatch(/kept_\d+\.jpg$/);
});
