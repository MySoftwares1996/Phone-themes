// The Phone app keeps clear of the status bar also when it was started without a screen, when React Native knows no height of it.
import {Text} from 'react-native';
import {act, create} from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const {createContext, useContext} = jest.requireActual('react');
  const SafeAreaInsetsContext = createContext({top: 0, bottom: 0, left: 0, right: 0});
  return {SafeAreaInsetsContext, SafeAreaProvider: ({children}: {children: unknown}) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext)};
});
jest.mock('../../modules/launcher-kit', () => ({LauncherKit: {statusBarHeight: () => 40, getSetting: () => null}}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({__esModule: true, default: () => ({width: 360, height: 792, scale: 3, fontScale: 1})}));

import {SafeArea} from '../../src/design/SafeArea';
import {useTopInset} from '../../src/dialer/components/insets';

const Room = () => <Text>{useTopInset()}</Text>;

test('its titles begin under the bar, though Android has put its own away', () => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<SafeArea><Room /></SafeArea>)));
  expect(tree.root.findByType(Text).props.children).toBe(40);
  act(() => tree.unmount());
});
