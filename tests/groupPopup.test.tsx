import { act, create } from 'react-test-renderer';
import { createElement } from 'react';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
jest.mock('../src/components/InstalledAppIcon', () => ({ InstalledAppIcon: ({ app }: { app: { label: string } }) => app.label }));

import { GroupPopup } from '../src/components/GroupPopup';
import { LauncherSettingsProvider } from '../src/settings/LauncherSettings';

test('an opened group shows its name and apps in order, and a tap outside closes it', () => {
  const onClose = jest.fn();
  const group = { name: 'Shopping', apps: ['First', 'Second'].map((label) => ({ label, packageName: label })) };
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(createElement(GroupPopup, { group: group as never, onClose, onOpened: jest.fn(), onScrolled: jest.fn() }))));
  const seen = JSON.stringify(tree.toJSON());
  expect(seen).toContain('Shopping');
  expect(seen.indexOf('First')).toBeLessThan(seen.indexOf('Second'));
  act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'All groups' && !!n.props.onPress)[0].props.onPress());
  expect(onClose).toHaveBeenCalled();
  act(() => tree.unmount());
});

test('the number of apps in a row is chosen in an opened group', () => {
  const group = { name: 'Shopping', apps: [{ label: 'First', packageName: 'First' }] };
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(createElement(LauncherSettingsProvider, null, createElement(GroupPopup, { group: group as never, onClose: jest.fn(), onOpened: jest.fn(), onScrolled: jest.fn() })))));
  const choice = (n: number) => tree.root.findAll((x) => x.props.accessibilityLabel === `${n} apps in a row` && !!x.props.onPress)[0];
  expect(choice(3).props.accessibilityState.selected).toBe(true);
  act(() => choice(5).props.onPress());
  expect(choice(5).props.accessibilityState.selected).toBe(true);
  expect(choice(3).props.accessibilityState.selected).toBe(false);
  act(() => tree.unmount());
});
