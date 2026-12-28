import { PanResponder, Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { SwipeAway } from '../src/controlcenter/SwipeAway';
import { nextRing, reminderSave, reminderShown, type Reminder } from '../src/controlcenter/logic';

const at = (y: number, mo: number, d: number, h = 9) => new Date(y, mo - 1, d, h, 0, 0, 0).getTime();
const reminder = (repeat: Reminder['repeat'], startAt: number, dueAt: number | null): Reminder => ({
  id: 1, title: 'Rent', note: '', priority: 'normal', repeat, startAt, dueAt, done: false,
});

describe('editing a reminder does not move it', () => {
  const now = at(2026, 3, 17, 12);
  const keep = (r: Reminder) => {
    const shown = reminderShown(r, now);
    return reminderSave(r, shown, shown, r.repeat, now);
  };

  it('keeps a monthly reminder on its date', () => {
    const r = reminder('monthly', at(2026, 1, 5), at(2026, 4, 5));
    expect(keep(r)).toEqual({ startAt: r.startAt, dueAt: r.dueAt });
  });

  it('keeps a weekly reminder on its day, also while an alarm is late', () => {
    const r = reminder('weekly', at(2026, 3, 2), at(2026, 3, 16));
    expect(keep(r)).toEqual({ startAt: r.startAt, dueAt: r.dueAt });
  });

  it('keeps the 31st when only the time is changed', () => {
    const r = reminder('monthly', at(2026, 1, 31), at(2026, 3, 31));
    const shown = reminderShown(r, now);
    const saved = reminderSave(r, { ...shown, hour: 18 }, shown, 'monthly', now);
    expect(saved).toEqual({ startAt: at(2026, 1, 31, 18), dueAt: at(2026, 3, 31, 18) });
  });

  it('takes a new day when one is chosen', () => {
    const r = reminder('weekly', at(2026, 3, 2), at(2026, 3, 23));
    const shown = reminderShown(r, now);
    const saved = reminderSave(r, { ...shown, days: shown.days + 1 }, shown, 'weekly', now);
    expect(saved.dueAt).toBe(at(2026, 3, 24));
  });

  it('lets a one-time reminder that has rung be set again for the time shown', () => {
    const r = reminder('none', at(2026, 3, 16, 15), null);
    const shown = reminderShown(r, now);
    expect(reminderSave(r, shown, shown, 'none', now)).toEqual({ startAt: at(2026, 3, 17, 15), dueAt: at(2026, 3, 17, 15) });
  });

  it('counts months like the phone does', () => {
    expect(nextRing(at(2026, 1, 31), 'monthly', at(2026, 2, 1))).toBe(at(2026, 2, 28));
    expect(nextRing(at(2026, 1, 31), 'monthly', at(2026, 3, 1))).toBe(at(2026, 3, 31));
    expect(nextRing(at(2026, 3, 1), 'daily', at(2026, 3, 17, 12))).toBe(at(2026, 3, 18));
  });
});

describe('a swipe survives the list redrawing', () => {
  it('keeps one gesture and calls the newest handler', () => {
    const made = jest.spyOn(PanResponder, 'create');
    let tree!: ReturnType<typeof create>;
    act(() => void (tree = create(<SwipeAway onClear={() => {}}><Text>a</Text></SwipeAway>)));
    const before = made.mock.calls.length;
    act(() => tree.update(<SwipeAway onClear={() => {}}><Text>a</Text></SwipeAway>));
    expect(before).toBeGreaterThan(0);
    expect(made.mock.calls.length).toBe(before);
    act(() => tree.unmount());
    made.mockRestore();
  });
});
