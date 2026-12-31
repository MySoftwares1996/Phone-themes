import type { AppNotification } from '../../modules/launcher-kit';

/**
 * Snooze is only for what one wants to come back to: chats, social networks, to-do lists, reminders, messages, calls, mail and
 * jobs. Told by the app's package, and by its name where the package says nothing. All others have none: shops, games, news.
 */
const PACKAGES = [
  // Chats and calls.
  /whatsapp|telegram|securesms|facebook\.orca|messenger|viber|discord|skype|tencent\.mm|imoim|kakao\.talk|jp\.naver\.line|truecaller|arattai|apps\.dynamite/,
  /microsoft\.teams|\bslack\b|zoom\.videomeetings|apps\.(tachyon|meetings)/,
  // Social networks.
  /facebook\.(katana|lite)|instagram|twitter|snapchat|reddit|linkedin/,
  // Messages, the phone and its people.
  /messaging|\b(mms|sms|messages?)\b|dialer|incallui|telecom|\bcontacts\b/,
  // Mail.
  /android\.gm\b|outlook|\b\w*mail\w*\b|protonmail/,
  // To-do lists, reminders, calendars and clocks.
  /to_?do|ticktick|anydo|\btasks?\b|android\.keep\b|notion|trello|asana|habit|planner|remind|calendar|alarm|clock/,
  // Jobs.
  /naukri|indeed|glassdoor|foundit|monster|internshala|workindia|hirist|instahyre|shine\b|\bapna\b|\bjobs?\b|upwork|freelancer/,
];
const NAMES = /\b(messages?|messaging|messenger|chats?|sms|e?mail|to[- ]?do|tasks?|reminders?|calendar|planner|dialer|contacts|clock|alarms?|jobs?|careers?)\b|^phone$/i;
/** The launcher's own: its reminders and the calls that were missed. */
const OWN = 'com.phonethemes.launcher';

export function mayWait(n: Pick<AppNotification, 'packageName' | 'appName'>): boolean {
  // A second copy of an app goes by "<package>@<profile>".
  const app = n.packageName.split('@')[0].toLowerCase();
  return app === OWN || PACKAGES.some((kind) => kind.test(app)) || NAMES.test(n.appName ?? '');
}
