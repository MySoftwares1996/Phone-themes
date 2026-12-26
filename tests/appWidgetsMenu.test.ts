import type { WidgetRequest } from '../src/widgets/widgetLayout';
import { onWidgetRequest, requestWidgets } from '../src/widgets/widgetLayout';

test('a widget chosen in an app’s menu reaches the home screen', () => {
  const got: WidgetRequest[] = [];
  const off = onWidgetRequest((r) => got.push(r));
  requestWidgets({ kind: 'hosted', hostId: 7, provider: 'a/b', label: 'Clock', size: 'small' });
  off();
  expect(got).toEqual([{ kind: 'hosted', hostId: 7, provider: 'a/b', label: 'Clock', size: 'small' }]);
});
