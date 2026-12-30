// The Photos widget: chosen on its own page, one after the other on the home screen, and gone with the widget.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';
import { treeOf } from './settingsTree';

const mockPick = jest.fn<Promise<string[]>, [string, boolean]>();
jest.mock('../modules/launcher-kit', () => {
  const base: Record<string, unknown> = {
    ...require('./helpers').shared.kit,
    getPhotoAppsAsync: async () => [{ packageName: 'phone.gallery', label: 'Photos' }],
    pickPhotosAsync: (app: string, many: boolean) => mockPick(app, many),
    isLockServiceOn: () => true,
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => Promise.resolve(null)) }) };
});
const mockFiles = new Set<string>();
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'ExponentFileSystem'
      ? {
          documentDirectory: 'file:///app/',
          copyAsync: async ({ to }: { to: string }) => void mockFiles.add(to.replace('file:///app/', '')),
          deleteAsync: async (at: string) => void mockFiles.delete(at.replace('file:///app/', '')),
          readDirectoryAsync: async () => [...mockFiles],
        }
      : null,
  requireNativeModule: () => ({}),
  requireNativeView: () => 'View',
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { applyBackup, makeBackup } from '../src/support/backup';
import { holdsWriting } from '../src/widgets/widgetLayout';
import { WidgetView } from '../src/widgets/widgets';

let r: ReactTestRenderer;
let s: ReturnType<typeof treeOf>;
beforeEach(() => {
  jest.useFakeTimers();
  mockFake.store.clear();
  mockFiles.clear();
  mockPick.mockReset();
  act(() => void (r = create(<WidgetView widget={{ id: 'w9', type: 'photos', size: 'medium' }} width={320} height={160} active apps={[]} />)));
  s = treeOf(r);
});
afterEach(() => {
  act(() => r.unmount());
  jest.useRealTimers();
});
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
const press = async (label: string) => {
  await act(async () => void s.named(label)!.props.onPress());
  await settle();
};
const saved = () => JSON.parse(mockFake.store.get('note:w9') ?? '{}');
const pictures = () => r.root.findAll((n) => typeof n.type === 'string' && !!n.props.source?.uri).map((n) => n.props.source.uri as string);

test('empty, a tap goes to the gallery; what was chosen there is kept and shown', async () => {
  mockPick.mockResolvedValue(['file:///cache/a.jpg', 'file:///cache/b.jpg']);
  await press('Photos, tap to choose');
  expect(mockPick).toHaveBeenCalledWith('phone.gallery', true);
  expect(saved().ids).toHaveLength(2);
  expect([...mockFiles]).toEqual([expect.stringMatching(/^widget-w9-\d+$/), expect.stringMatching(/^widget-w9-\d+$/)]);
  expect(s.shows('1 of 2')).toBe(true);
  await press('Change photo: Every hour');
  await press('Every day');
  await press('Mixed order');
  expect(saved()).toMatchObject({ pace: '1d', mixed: true });
  await press('Done');
  expect(s.named('Photos, 2 chosen')).toBeTruthy();
  expect(saved().ids).toContain(pictures()[0]);
  expect(holdsWriting('w9')).toBe(true);
});

test('nothing chosen: the page goes again', async () => {
  mockPick.mockResolvedValue([]);
  await press('Photos, tap to choose');
  expect(s.named('Done')).toBeUndefined();
  expect(s.named('Photos, tap to choose')).toBeTruthy();
});

test('a photo taken out goes from the widget and, once the page is closed, from the phone’s memory', async () => {
  mockPick.mockResolvedValue(['file:///cache/a.jpg', 'file:///cache/b.jpg']);
  await press('Photos, tap to choose');
  mockFiles.add('widget-w91-5').add('turn-7');
  const [first, second] = saved().ids as string[];
  await press('Take this photo out');
  expect(saved().ids).toEqual([second]);
  // What belongs to another widget or to the wallpapers stays.
  await press('Done');
  expect([...mockFiles].sort()).toEqual([second.replace('file:///app/', ''), 'turn-7', 'widget-w91-5'].sort());
  expect(first).not.toBe(second);
});

test('a photo whose file is gone leaves the place to choose others', async () => {
  mockPick.mockResolvedValue(['file:///cache/a.jpg']);
  await press('Photos, tap to choose');
  await press('Done');
  act(() => r.root.findAll((n) => typeof n.type === 'string' && !!n.props.source?.uri)[0].props.onError());
  expect(s.named('Photos, tap to choose')).toBeTruthy();
});

test('a saved file says how they change, not where they are; put back here, they are still shown', async () => {
  mockFake.store.set('homeWidgets', JSON.stringify([{ id: 'w9', type: 'photos', size: 'medium' }]));
  mockPick.mockResolvedValue(['file:///cache/a.jpg']);
  await press('Photos, tap to choose');
  await press('Done');
  const { ids } = saved();
  const file = makeBackup(new Date(2026, 11, 30));
  expect(JSON.stringify(file)).not.toContain('file:///');
  applyBackup(file);
  expect(saved().ids).toEqual(ids);
});
