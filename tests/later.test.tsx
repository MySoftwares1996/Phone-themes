import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { later, loadTheRest } from '../src/design/later';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a screen is loaded as it is first shown, and stays so that it can go', () => {
  const load = jest.fn(() => ({ word }: { word: string }) => <Text>{word}</Text>);
  const Page = later(load);
  let page: ReactTestRenderer;
  act(() => void (page = create(<Page shown={false} word="one" />)));
  expect(load).not.toHaveBeenCalled();
  expect(page!.toJSON()).toBeNull();
  act(() => page.update(<Page shown word="two" />));
  expect(JSON.stringify(page!.toJSON())).toContain('two');
  act(() => page.update(<Page shown={false} word="three" />));
  expect(JSON.stringify(page!.toJSON())).toContain('three');
  expect(load).toHaveBeenCalledTimes(1);
});

test('the rest is loaded one by one after the start; one that fails does not hold up the others', () => {
  const page = jest.fn(() => () => null);
  later(page);
  const bad = jest.fn(() => {
    throw new Error('no');
  });
  const good = jest.fn();
  const stop = loadTheRest([bad, good]);
  expect(page).not.toHaveBeenCalled();
  jest.advanceTimersByTime(10_000);
  expect(page).toHaveBeenCalledTimes(1);
  expect(bad).toHaveBeenCalledTimes(1);
  expect(good).toHaveBeenCalledTimes(1);
  stop();
});

/** Settings, the lock screen and the centres were all read before the home screen could show. */
test('the home screen does not load the other screens as it starts', () => {
  jest.isolateModules(() => {
    const load = (name: string) => jest.doMock(name, () => {
      throw new Error(`${name} was loaded at the start`);
    });
    for (const name of ['../src/components/HelpSheet', '../src/lockscreen/LockScreen', '../src/controlcenter/Panel', '../src/components/SearchScreen', '../src/components/Recents']) load(name);
    expect(require('../App').default).toBeTruthy();
  });
});
