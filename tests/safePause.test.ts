const template = `class MainActivity : ReactActivity() {
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }
}
`;

jest.mock('expo/config-plugins', () => ({ withMainActivity: (config: unknown, change: (c: unknown) => unknown) => change(config) }));

const withSafePause = require('../plugins/with-safe-pause') as (c: object) => { modResults: { contents: string } };
const run = (contents: string) => withSafePause({ modResults: { language: 'kt', contents } }).modResults.contents;

// The home screen crashed with "Pausing an activity that is not the current activity" although the screen's own
// onPause caught it: Expo calls the delegate later, from a coroutine.
test('the pause crash is caught in the delegate and in the screen', () => {
  const out = run(template);
  expect(out.match(/catch \(e: AssertionError\)/g)).toHaveLength(2);
  expect(out).toMatch(/fabricEnabled\s*\) \{\s*override fun onPause/);
  expect(run(out)).toBe(out);
});

test('a template without the delegate stops the build instead of leaving the crash in', () => {
  expect(() => run('class MainActivity {\n}\n')).toThrow('delegate was not found');
});
