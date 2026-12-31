import { mayWait } from '../src/controlcenter/snooze';

const of = (packageName: string, appName = '') => mayWait({ packageName, appName });

test('Snooze is for chats, social networks, to-do lists, reminders, messages, calls, mail and jobs', () => {
  for (const app of [
    'com.whatsapp', 'com.whatsapp.w4b', 'com.whatsapp@999', 'com.facebook.katana', 'com.facebook.orca', 'com.instagram.android', 'org.telegram.messenger',
    'com.google.android.apps.messaging', 'com.android.mms', 'com.google.android.dialer', 'com.google.android.gm', 'com.microsoft.office.outlook', 'com.todoist',
    'com.ticktick.task', 'com.google.android.calendar', 'naukriApp.appModules.login', 'com.linkedin.android', 'com.phonethemes.launcher',
  ]) expect([app, of(app)]).toEqual([app, true]);
  expect(of('com.maker.thing', 'Reminders')).toBe(true);
});

test('and for no other: shops, games, news, music, banks', () => {
  for (const app of ['com.olacabs.customer', 'com.jio.media.jiobeats', 'in.swiggy.android', 'com.phonepe.app', 'com.king.candycrushsaga', 'com.google.android.youtube', 'com.flipkart.android', 'com.android.systemui'])
    expect([app, of(app, 'Something')]).toEqual([app, false]);
});
