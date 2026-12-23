import { buildSetupChecks, setupProgress } from '../src/settings/health';

const base = {
  isDefault: true,
  notificationAccess: true,
  overlayWanted: false,
  overlayPermitted: true,
  topEdge: true,
  topEdgeEnabled: true,
};

describe('setup progress', () => {
  it('omits the Wi-Fi name step when it cannot be asked', () => {
    expect(buildSetupChecks(base).some((c) => c.id === 'wifiName')).toBe(false);
  });

  it('names the next step and counts what is done', () => {
    const p = setupProgress(buildSetupChecks({ ...base, notificationAccess: false, wifiName: false }));
    expect(p.next?.id).toBe('notifications');
    expect(p.done).toBe(p.total - 2);
  });

  it('has no next step when everything is done', () => {
    const p = setupProgress(buildSetupChecks({ ...base, wifiName: true }));
    expect(p.next).toBeNull();
    expect(p.done).toBe(p.total);
  });
});
