import { act, create } from 'react-test-renderer';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
const mockLaunch = jest.fn(() => Promise.resolve());
jest.mock('../src/launch', () => ({ launchIntent: (...a: unknown[]) => mockLaunch(...(a as [])) }));

import { groupApps } from '../src/appGroups';
import { addGroup, groupTitle, moveApp, removeGroup, renameGroup, showAppMenu } from '../src/appMenu';
import { GROUP_NAMES } from '../src/appGroups';
import { AppMenu } from '../src/components/AppMenu';

const app = { packageName: 'com.google.android.youtube', label: 'YouTube' };
const groupsOf = (moves: Record<string, string>) => groupApps([app], moves).map((g) => g.name);

test('an app moved by hand is in its new group, and moving it home forgets the move', () => {
  expect(groupsOf({})).toEqual(['Entertainment']);
  // Saved under an older, finer name: shown in the box that took it in.
  expect(groupsOf({ [app.packageName]: 'Work' })).toEqual(['Productivity & Finance']);
  expect(groupsOf({ [app.packageName]: 'No such group' })).toEqual(['Entertainment']);
  moveApp(app.packageName, 'Work');
  expect(JSON.parse(mockFake.store.get('groupMoves')!)).toEqual({ [app.packageName]: 'Work' });
  moveApp(app.packageName, null);
  expect(JSON.parse(mockFake.store.get('groupMoves')!)).toEqual({});
});

test('the menu offers open, move, app info and uninstall, and moves the app', () => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<AppMenu />)));
  const row = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  act(() => showAppMenu(app));
  for (const label of ['Open', 'Move to group', 'App info', 'Uninstall']) expect(row(label)).toBeTruthy();
  act(() => row('App info').props.onPress());
  expect(mockLaunch).toHaveBeenCalledWith('android.settings.APPLICATION_DETAILS_SETTINGS', { data: `package:${app.packageName}` });
  act(() => showAppMenu(app));
  act(() => row('Uninstall').props.onPress());
  expect(mockLaunch).toHaveBeenLastCalledWith('android.intent.action.DELETE', { data: `package:${app.packageName}` });
  act(() => showAppMenu(app));
  act(() => row('Move to group').props.onPress());
  act(() => row('Games').props.onPress());
  expect(JSON.parse(mockFake.store.get('groupMoves')!)).toEqual({ [app.packageName]: 'Games' });
  expect(row('Open')).toBeUndefined();
  act(() => tree.unmount());
});

test('a new group can be made straight from the menu, and the app goes into it', () => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<AppMenu />)));
  const named = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && (typeof n.props.onPress === 'function' || typeof n.props.onChangeText === 'function'))[0];
  act(() => showAppMenu(app));
  act(() => named('Create new group').props.onPress());
  act(() => named('Group name').props.onChangeText('My videos'));
  act(() => named('Create and move').props.onPress());
  expect(JSON.parse(mockFake.store.get('groupMoves')!)).toEqual({ [app.packageName]: 'My videos' });
  act(() => removeGroup('My videos'));
  act(() => tree.unmount());
});

test('groups of one\'s own: add, rename and remove', () => {
  const id = addGroup('Office', GROUP_NAMES);
  expect(addGroup(' office ', GROUP_NAMES)).toBe(id);
  expect(addGroup('entertainment', GROUP_NAMES)).toBe('Entertainment');
  moveApp(app.packageName, id);
  expect(groupApps([app], { [app.packageName]: id }, [id]).map((g) => g.name)).toEqual(['Office']);
  renameGroup(id, 'Work things');
  expect(groupTitle(id)).toBe('Work things');
  removeGroup(id);
  expect(groupTitle(id)).toBe('Office');
  expect(JSON.parse(mockFake.store.get('groupMoves')!)).toEqual({});
});
