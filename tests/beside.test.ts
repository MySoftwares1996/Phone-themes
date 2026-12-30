import { besidePlace } from '../src/components/Beside';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: null }));

test('the menu of an icon stays on the screen wherever the icon lies, and never covers it (100,000 places)', () => {
  let seed = 7;
  const next = (from: number, to: number) => from + ((seed = (seed * 48271) % 2147483647) / 2147483647) * (to - from);
  for (let i = 0; i < 100000; i++) {
    const width = next(320, 900);
    const height = next(600, 1000);
    const insets = { top: next(0, 50), bottom: next(0, 48) };
    const size = next(40, 72);
    const y = next(insets.top, height - insets.bottom - size);
    const m = besidePlace([next(0, width - size), y, size, size], { width, height }, insets);
    expect(m.left).toBeGreaterThanOrEqual(12);
    expect(m.left + m.width).toBeLessThanOrEqual(width - 12 + 0.001);
    const top = m.down ? m.edge : height - m.edge - m.tallest;
    if (m.down) expect(top).toBeGreaterThan(y + size);
    else expect(height - m.edge).toBeLessThan(y);
    expect(top).toBeGreaterThanOrEqual(insets.top);
    expect(top + m.tallest).toBeLessThanOrEqual(height - insets.bottom + 0.001);
    expect(m.tallest).toBeGreaterThan(200);
  }
});
