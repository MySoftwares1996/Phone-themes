import { applyLook, DEFAULT_LOCK, LOOKS, MAX_SAVED_LOCKS, MAX_WIDGETS, normalizeLock, normalizeSaved, STYLES } from '../src/lockscreen/config';
import { terminalLines } from '../src/lockscreen/LockScreen';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: null }));

describe('finished lock-screen looks', () => {
  test.each(LOOKS.map((l) => [l.id, l] as const))('%s is a complete, valid design', (_id, look) => {
    const made = applyLook(DEFAULT_LOCK, look);
    expect(made.look).toBe(look.id);
    expect(made.style).toBe(look.preset.style);
    // Nothing the look asked for was dropped by validation.
    expect(made.widgets).toEqual(look.preset.widgets);
    expect(made.widgets.length).toBeLessThanOrEqual(MAX_WIDGETS);
    expect(STYLES.some((s) => s.id === made.style)).toBe(true);
    expect(made.clockSize).toBe(look.preset.clockSize);
    expect(made.tiles).toBe(look.preset.tiles);
  });

  test('a look keeps the person’s privacy, time format and comfort settings', () => {
    const mine = { ...DEFAULT_LOCK, privacy: 'show' as const, hour24: true, dim: 0.3, nightDim: false };
    const made = applyLook(mine, LOOKS[0]);
    expect(made.privacy).toBe('show');
    expect(made.hour24).toBe(true);
    expect(made.dim).toBe(0.3);
    expect(made.nightDim).toBe(false);
  });

  test('look ids are unique', () => {
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
  });
});

describe('saved lock screens and older settings', () => {
  test('settings from before the looks load with defaults', () => {
    const old = normalizeLock({ style: 'stacked', widgets: ['weather'] });
    expect(old.look).toBe('custom');
    expect(old.tiles).toBe('solid');
  });

  test('unknown look and tile values fall back', () => {
    const odd = normalizeLock({ look: 'nope', tiles: 'nope', style: 'nope' });
    expect(odd.look).toBe('custom');
    expect(odd.tiles).toBe('solid');
    expect(odd.style).toBe(DEFAULT_LOCK.style);
  });

  test('saved screens are made whole, deduplicated and capped', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `a${i}`, name: `n${i}`, config: { style: 'dim' } }));
    const out = normalizeSaved([{ id: 'x', name: 'one', config: {} }, { id: 'x', name: 'dup', config: {} }, null, 7, { id: 'y' }, ...many]);
    expect(out[0]).toMatchObject({ id: 'x', name: 'one' });
    expect(out.filter((s) => s.id === 'x')).toHaveLength(1);
    expect(out).toHaveLength(MAX_SAVED_LOCKS);
    expect(out[1].config.style).toBe('dim');
    expect(normalizeSaved('garbage')).toEqual([]);
  });
});

describe('Terminal facts', () => {
  const base = { weather: { temp: 22, code: 2 }, battery: 75, charging: false, event: null, unread: 3 };
  test('lists only what is known', () => {
    expect(terminalLines(base, 'Wed, 23 Dec', 'cloudy')).toEqual(['date wed 23 dec', 'weather cloudy 22°', 'battery 75%', 'unread 3']);
    expect(terminalLines({ ...base, weather: null, battery: null }, 'Wed, 23 Dec', null)).toEqual(['date wed 23 dec', 'unread 3']);
  });
});
