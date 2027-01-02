import { behindOf, BEHIND_CHOICES } from '../src/components/WallpaperStrip';

describe('Behind the bar', () => {
  it('is the wallpaper until one picks the colour', () => {
    expect(behindOf('')).toBe('wallpaper');
    expect(behindOf('wallpaper')).toBe('wallpaper');
    expect(behindOf('something old')).toBe('wallpaper');
    expect(behindOf('colour')).toBe('colour');
    expect(BEHIND_CHOICES[0]).toBe('wallpaper');
  });
});
