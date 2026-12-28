const mockStore = new Map<string, string>();
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: { getSetting: (k: string) => mockStore.get(k) ?? '', setSetting: (k: string, v: string) => void mockStore.set(k, v), addListener: () => ({ remove: () => {} }) },
}));

const JUNK = ['null', '5', '"x"', 'true', '[]', '{}', '[null]', '[1,2]', '{"custom":5,"names":null}', '{"known":5,"added":null}', '{"a":null}', 'not json'];
const KEYS = ['recentApps', 'openCounts', 'groupMoves', 'groupConfig', 'mutedApps', 'appRests', 'emergencyCard', 'quietErrors', 'ncLook', 'launcherSettings', 'beforeTheme', 'homeWidgets', 'librarySeen', 'lockStyle', 'lockSlots', 'note:w1'];
const APPS = [{ packageName: 'a.b', label: 'Bank' }] as never[];

test('damaged saved data never throws', () => {
  const failed: string[] = [];
  for (const junk of JUNK) {
    KEYS.forEach((k) => mockStore.set(k, junk));
    jest.isolateModules(() => {
      const o = require('../src/openedApps');
      const menu = require('../src/appMenu');
      const groups = require('../src/appGroups');
      const checks: Record<string, () => unknown> = {
        byUse: () => o.byUse(APPS),
        suggestions: () => o.getOpenedApps().filter(Boolean),
        record: () => o.recordAppOpened('a.b'),
        groupNames: () => menu.groupCalled('x', ['Social']),
        addGroup: () => menu.addGroup('Mine', ['Social']),
        rename: () => menu.renameGroup('Mine', 'Yours'),
        move: () => menu.moveApp('a.b', 'Mine'),
        remove: () => menu.removeGroup('Mine'),
        group: () => groups.groupApps(APPS),
        muted: () => require('../src/controlcenter/muted').muteApp('p', 'n'),
        rest: () => require('../src/rest').restOf('a.b'),
        emergency: () => require('../src/emergency').showsEmergency(require('../src/emergency').loadEmergency()),
        errors: () => [require('../src/support/errorLog').noted('t')('why'), require('../src/support/errorLog').quietErrorLines()],
        nc: () => require('../src/controlcenter/NcLook').loadNc(),
        theme: () => require('../src/settings/themes').undoTheme(() => {}),
        recent: () => require('../src/recentlyAdded').recentlyAdded(APPS),
        lock: () => require('../src/lockscreen/config').loadScreens(),
        writing: () => require('../src/widgets/widgetLayout').holdsWriting('w1'),
      };
      for (const [name, run] of Object.entries(checks)) {
        try {
          run();
        } catch (e) {
          failed.push(`${name} with ${junk}: ${(e as Error).message.slice(0, 60)}`);
        }
      }
    });
  }
  expect(failed).toEqual([]);
});
