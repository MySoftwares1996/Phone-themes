import { buildSetupChecks, setupProgress } from '../src/settings/health';

const base = { isDefault: true, notificationAccess: true };

describe('setup progress', () => {
  it('names the next step and counts what is done', () => {
    const p = setupProgress(buildSetupChecks({ ...base, notificationAccess: false }));
    expect(p.next?.id).toBe('notifications');
    expect(p.done).toBe(p.total - 1);
  });

  it('has no next step when everything is done', () => {
    const p = setupProgress(buildSetupChecks(base));
    expect(p.next).toBeNull();
    expect(p.done).toBe(p.total);
  });

  it('mentions the old top swipe only while it is on, and never as a task', () => {
    expect(buildSetupChecks(base).some((c) => c.id === 'topSwipe')).toBe(false);
    const on = buildSetupChecks({ ...base, topSwipeOn: true });
    expect(on.some((c) => c.id === 'topSwipe')).toBe(true);
    expect(setupProgress(on).next).toBeNull();
  });
});
