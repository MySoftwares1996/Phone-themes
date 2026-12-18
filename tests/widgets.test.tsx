import { act, create } from 'react-test-renderer';
import { shared as mockFake } from './helpers';

// Every native call answers "nothing yet" (null, or a promise of null): what the widgets see on first draw.
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => (name in target ? target[name] : () => Promise.resolve(null)),
  });
  return { LauncherKit: kit };
});

import { WIDGET_INFO, type PlacedWidget, type WidgetType } from '../src/widgets/widgetLayout';
import { WidgetView } from '../src/widgets/widgets';
import { quietErrorLines } from '../src/support/errorLog';

const types = Object.keys(WIDGET_INFO) as WidgetType[];

beforeEach(() => {
  mockFake.store.clear();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe.each(types)('%s widget', (type) => {
  test.each(WIDGET_INFO[type].sizes)('draws at size %s without failing', (size) => {
    const widget: PlacedWidget = { id: 'w1', type, size, app: 'com.example.app' };
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<WidgetView widget={widget} width={size === 'small' ? 160 : 340} height={160} active apps={[]} />);
    });
    // The error guard would hide a crash behind "Widget unavailable": that card, or a recorded failure, is a bug.
    expect(JSON.stringify(tree.toJSON())).not.toContain('Widget unavailable');
    expect(quietErrorLines()).toEqual([]);
    act(() => tree.unmount());
  });
});
