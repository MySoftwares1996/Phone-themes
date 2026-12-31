// What the Messages app makes of the phone's messages: who wrote, what kind, which belong together, when.
import type { Chat, Message } from '../src/messages/native';
import { around, bitsOf, dayTime, isUnknown, kindOf, linesOf, listTime, onlyEmoji, readyTimes, senderName, showFor, smsCount, titleOf } from '../src/messages/logic';

const who = (number: string, name: string | null = null) => ({ number, name, photo: null, star: false });
const chat = (number: string, last: string, name: string | null = null): Pick<Chat, 'who' | 'last'> => ({ who: [who(number, name)], last });
const at = new Date(2026, 11, 31, 11, 52).getTime();
const m = (id: string, minutes: number, text: string, more: Partial<Message> = {}): Message => ({ id, thread: 1, at: at + minutes * 60_000, text, mine: true, from: 'a', sub: 1, state: 'sent', code: null, ...more });

test('chats are sorted by who writes and what they say', () => {
  expect(kindOf(chat('9800000001', 'Rs 500 credited to your account'))).toBe('people');
  expect(kindOf(chat('VM-DEMOBK-S', '482913 is your OTP to log in.'))).toBe('code');
  expect(kindOf(chat('AD-DEMOBK-T', 'Rs 2,500 credited to a/c XX1234'))).toBe('bank');
  expect(kindOf(chat('VM-DEMSHP-P', 'The new things are here'))).toBe('offer');
  expect(kindOf(chat('DEMSHP', 'Flat 50% off this weekend'))).toBe('offer');
  expect(kindOf(chat('AX-COURIR-S', 'Your parcel comes today'))).toBe('more');
});

test('names of senders and groups, and who is unknown', () => {
  expect(senderName('VM-DEMOBK-S')).toBe('DEMOBK');
  expect(senderName('+91 98000 00001')).toBe('+91 98000 00001');
  expect(titleOf([who('1', 'Ravi Kumar'), who('2', 'Priya')])).toBe('Ravi, Priya');
  expect([chat('9800000001', ''), chat('9800000001', '', 'Amma'), chat('56161', ''), chat('VM-DEMOBK-S', '')].map(isUnknown)).toEqual([true, false, false, false]);
});

test('one SMS to a group is one line, as bad as the worst of them', () => {
  const lines = linesOf([m('s4', 5, 'Ok', { mine: false, from: 'b', state: 'in' }), m('s3', 0, 'At 4?', { from: 'c', state: 'failed' }), m('s2', 0, 'At 4?', { from: 'b' })]);
  expect(lines.map((l) => [l.id, l.all, l.state, l.day, l.gap])).toEqual([['s4', ['s4'], 'in', false, true], ['s2', ['s2', 's3'], 'failed', true, true]]);
  // The same words sent twice to one person stay two.
  expect(linesOf([m('s3', 0.1, 'Ok'), m('s2', 0, 'Ok')])).toHaveLength(2);
  // After an hour of silence the time stands there again.
  expect(linesOf([m('s3', 61, 'b'), m('s2', 0, 'a')])[0].day).toBe(true);
});

test('links, addresses and telephone numbers can be tapped; amounts and account numbers not', () => {
  const urls = (text: string) => bitsOf(text).flatMap((b) => b.url ?? []);
  expect(urls('See https://a.example/x?y=1. Or www.b.example, or me@c.example')).toEqual(['https://a.example/x?y=1', 'https://www.b.example', 'mailto:me@c.example']);
  expect(urls('Call 98000 00001 or +91 98000-00002')).toEqual(['tel:9800000001', 'tel:+919800000002']);
  expect(urls('Order 123456789012 of Rs 25000 on 31-12-2026')).toEqual([]);
  expect(bitsOf('Call 9800000001 now').map((b) => b.text).join('')).toBe('Call 9800000001 now');
});

test('times', () => {
  const day = 86_400_000;
  expect(listTime(at - day, at)).toBe('Yesterday');
  expect(listTime(at - 3 * day, at)).toBe('Monday');
  expect(dayTime(at, at)).toMatch(/^Today 11:52/);
  expect(dayTime(at + day, at)).toMatch(/^Tomorrow/);
  expect(readyTimes(new Date(at)).map((t) => t.label)).toEqual(['In 1 hour', 'Tonight', 'Midnight', 'Tomorrow morning']);
  expect(readyTimes(new Date(2026, 11, 31, 22)).map((t) => t.label)).not.toContain('Tonight');
  expect(readyTimes(new Date(at)).every((t) => t.at > at)).toBe(true);
});

test('effects, large emoji, the place of a word, and the count of SMS', () => {
  expect([showFor('Happy Birthday!'), showFor('Congratulations 🎉'), showFor('Hello')]).toEqual(['balloons', 'confetti', null]);
  expect(['👍', '❤️😂', '👨‍👩‍👧', '👍 ok', '5', ''].map(onlyEmoji)).toEqual([true, true, true, false, false, false]);
  expect(around('The meeting is moved', 'MEET')).toEqual({ before: 'The ', hit: 'meet', after: 'ing is moved' });
  expect(around('Hello', 'x')).toBeNull();
  expect(['a'.repeat(160), 'a'.repeat(161), 'అ'.repeat(70), 'అ'.repeat(71)].map(smsCount)).toEqual([1, 2, 1, 2]);
});

test('read anew, what has not changed stays the very same: nothing is drawn again for it', () => {
  const { kept } = require('../src/messages/store');
  const was = [{ id: 1, last: 'a' }, { id: 2, last: 'b' }];
  expect(kept(was, [{ id: 1, last: 'a' }, { id: 2, last: 'b' }])).toBe(was);
  const now = kept(was, [{ id: 2, last: 'c' }, { id: 1, last: 'a' }]);
  expect(now).toEqual([{ id: 2, last: 'c' }, { id: 1, last: 'a' }]);
  expect(now[1]).toBe(was[0]);
  expect(kept(was, [{ id: 1, last: 'a' }])).toHaveLength(1);
  expect(kept(null, was)).toBe(was);
});
