import {focusActive, focusSummary, inWindow, nextOccurrence, stepTime, timeLabel} from '../../src/dialer/logic/focus';
import {findDuplicates, hasRealName, nameKey, unnamed} from '../../src/dialer/logic/duplicates';
import type {ContactPerson} from '../../src/dialer/logic/contacts';

const person = (contactId: number, name: string, numbers: string[]): ContactPerson => ({contactId, name, numbers, photoUri: null, starred: false});

describe('focus', () => {
  it('overnight window crosses midnight', () => {
    expect(inWindow(22 * 60, 7 * 60, 23 * 60)).toBe(true);
    expect(inWindow(22 * 60, 7 * 60, 3 * 60)).toBe(true);
    expect(inWindow(22 * 60, 7 * 60, 7 * 60)).toBe(false);
    expect(inWindow(22 * 60, 7 * 60, 12 * 60)).toBe(false);
    expect(inWindow(8 * 60, 8 * 60, 8 * 60)).toBe(false);
  });
  it('labels times', () => {
    expect(timeLabel(0)).toBe('12:00 am');
    expect(timeLabel(12 * 60 + 30)).toBe('12:30 pm');
    expect(timeLabel(22 * 60)).toBe('10:00 pm');
    expect(timeLabel(7 * 60 + 5)).toBe('7:05 am');
  });
  it('steps wrap around midnight', () => {
    expect(stepTime(23 * 60 + 30, 30)).toBe(0);
    expect(stepTime(0, -30)).toBe(23 * 60 + 30);
  });
  const at = (h: number, m = 0) => new Date(2026, 11, 24, h, m).getTime();
  const base = {now: false, until: 0, scheduled: true, from: 22 * 60, to: 7 * 60};
  it('summarises the state', () => {
    expect(focusActive(base, at(23))).toBe(true);
    expect(focusSummary(base, at(23))).toBe('Quiet time is on until 7:00 am.');
    expect(focusSummary(base, at(12))).toBe('Quiet time is off. It starts at 10:00 pm.');
    expect(focusSummary({...base, now: true}, at(12))).toBe('Quiet time is on until you turn it off.');
    expect(focusSummary({...base, scheduled: false}, at(23))).toBe('Quiet time is off.');
  });
  it('a timed Focus Now runs out by itself', () => {
    const timed = {...base, scheduled: false, now: true, until: at(15, 20)};
    expect(focusActive(timed, at(14, 30))).toBe(true);
    expect(focusSummary(timed, at(14, 30))).toBe('Quiet time is on until 3:20 pm.');
    expect(focusActive(timed, at(15, 20))).toBe(false);
    expect(focusSummary(timed, at(16))).toBe('Quiet time is off.');
  });
  it('finds the next morning', () => {
    expect(nextOccurrence(7 * 60, at(23))).toBe(new Date(2026, 11, 25, 7).getTime());
    expect(nextOccurrence(7 * 60, at(5))).toBe(at(7));
  });
});

describe('duplicates', () => {
  it('finds people who share a number in any format', () => {
    const g = findDuplicates([person(1, 'Asha Test', ['+91 90000 67890']), person(2, 'Anu', ['09000067890']), person(3, 'Other', ['9999911111'])]);
    expect(g).toHaveLength(1);
    expect(g[0].people.map(p => p.contactId)).toEqual([1, 2]);
    expect(g[0].reason).toBe('number');
  });
  it('finds the same name written differently', () => {
    const g = findDuplicates([person(1, 'Meena', ['9000000001']), person(2, ' meena ', ['9000000002'])]);
    expect(g).toHaveLength(1);
    expect(g[0].reason).toBe('name');
    expect(g[0].likely).toBe(false);
  });
  it('puts shared-number groups before same-name-only groups', () => {
    const g = findDuplicates([person(1, 'Ravi', ['9000000001']), person(2, 'Ravi', ['9000000002']), person(3, 'Sam', ['9000000003']), person(4, 'Samuel', ['9000000003'])]);
    expect(g.map(x => x.likely)).toEqual([true, false]);
  });
  it('links through both rules into one group', () => {
    const g = findDuplicates([person(1, 'A Kumar', ['9000000001']), person(2, 'Ajay', ['9000000001']), person(3, 'ajay', ['9000000003'])]);
    expect(g).toHaveLength(1);
    expect(g[0].people).toHaveLength(3);
    expect(g[0].reason).toBe('both');
  });
  it('leaves out dismissed groups and unrelated people', () => {
    const people = [person(1, 'Sam', ['9000000001']), person(2, 'Sam', ['9000000002']), person(3, 'Tom', ['9000000003'])];
    const first = findDuplicates(people);
    expect(first).toHaveLength(1);
    expect(findDuplicates(people, new Set([first[0].key]))).toHaveLength(0);
  });
  it('does not match numbers as names or very short numbers', () => {
    expect(findDuplicates([person(1, '+91 90000 00001', ['9000000001']), person(2, '9000000001x', ['9000000009'])])).toHaveLength(0);
    expect(findDuplicates([person(1, 'A', ['100']), person(2, 'B', ['100'])])).toHaveLength(0);
  });
  it('name helpers', () => {
    expect(nameKey('Asha  Test.')).toBe('asha test');
    expect(hasRealName('+91 90000')).toBe(false);
    expect(unnamed([person(1, '+91 90000 67890', ['1']), person(2, 'Sam', ['2'])]).map(p => p.contactId)).toEqual([1]);
  });
});
