import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { NoticeCard } from '../src/components/NoticeCard';

const mockCalls: unknown[][] = [];
const mockItems = [
  { key: 'music', packageName: 'p.music', appName: 'Music', title: 'A song', text: '', postTime: 3, clearable: false, actions: [] },
  { key: 'task', packageName: 'p.todo', appName: 'To do', title: 'Pending: call back', text: 'Not done yet', postTime: 2, clearable: true, actions: [{ index: 0, title: 'Done', reply: false }] },
];

jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 1,
    getNotifications: () => mockItems,
    getSetting: () => '',
    setSetting: () => {},
    getAppIconAsync: async () => '',
    openNotification: () => true,
    dismissNotification: (key: string) => mockCalls.push(['dismiss', key]),
    addListener: () => ({ remove: () => {} }),
  },
}));
jest.mock('../src/controlcenter/native', () => ({
  controlCenter: { notificationAction: (...a: unknown[]) => mockCalls.push(['action', ...a]) > 0, snoozeNotification: () => true },
  readSaved: () => null,
}));

test('the home card shows the newest notification that can be cleared, and its app’s buttons work', async () => {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<NoticeCard />);
  });
  const shows = (words: string) => r.root.findAll((n) => n.props.children === words).length > 0;
  expect(shows('Pending: call back')).toBe(true);
  expect(shows('A song')).toBe(false);
  expect(shows('Snooze 1 hour')).toBe(false);
  const done = r.root.findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress && n.findAll((c) => c.props.children === 'Done').length > 0);
  await act(async () => done[0].props.onPress());
  expect(mockCalls).toContainEqual(['action', 'task', 0, '']);
  await act(async () => r.unmount());
});
