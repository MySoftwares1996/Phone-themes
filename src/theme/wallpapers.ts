/** Wallpapers the launcher can put on the home screen and the lock screen. */
export type Wallpaper = {
  id: string;
  name: string;
  /** Top to bottom. */
  colors: [string, string, ...string[]];
};

export const WALLPAPERS: Wallpaper[] = [
  { id: 'default', name: 'Slate', colors: ['#1E2A3A', '#2E4057', '#4F6D7A'] },
  { id: 'midnight', name: 'Midnight', colors: ['#050816', '#10163A', '#2A2F6B'] },
  { id: 'ocean', name: 'Ocean', colors: ['#0B2A3A', '#14506B', '#2A8FA3'] },
  { id: 'aurora', name: 'Aurora', colors: ['#0A1F1C', '#14625A', '#5AC8A8'] },
  { id: 'sunset', name: 'Sunset', colors: ['#2B1040', '#8E3A6B', '#F08A5D'] },
  { id: 'dusk', name: 'Dusk', colors: ['#1B1033', '#4A3A8C', '#9B8CE6'] },
  { id: 'forest', name: 'Forest', colors: ['#0B1F14', '#1F4D2E', '#5E9E5A'] },
  { id: 'rose', name: 'Rose', colors: ['#2A0F1E', '#8C2F55', '#F28CA8'] },
  { id: 'sky', name: 'Sky', colors: ['#16324F', '#3F7CB5', '#9CCBF0'] },
  { id: 'sand', name: 'Sand', colors: ['#3B2F26', '#8A6F57', '#D9BE9B'] },
  { id: 'graphite', name: 'Graphite', colors: ['#0E0F12', '#23262D', '#3A3F4A'] },
  { id: 'black', name: 'Black', colors: ['#000000', '#050505', '#0C0C0C'] },
];

export function getWallpaper(id: string | undefined): Wallpaper {
  return WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0];
}

/** What is on the home screen and lock screen right now, from the settings. */
export function resolveWallpapers(settings: {
  homeWallpaper: string;
  lockWallpaper: string;
  homePhoto: string;
  lockPhoto: string;
}) {
  const homeIsPhoto = settings.homeWallpaper === 'photo' && !!settings.homePhoto;
  const lockSame = settings.lockWallpaper === 'same';
  const lockIsPhoto = lockSame ? homeIsPhoto : settings.lockWallpaper === 'photo' && !!settings.lockPhoto;
  const home = getWallpaper(settings.homeWallpaper);
  const lock = lockSame ? home : getWallpaper(settings.lockWallpaper);
  const homePhoto = homeIsPhoto ? settings.homePhoto : null;
  const lockPhoto = lockIsPhoto ? (lockSame ? settings.homePhoto : settings.lockPhoto) : null;
  return {
    /** Changes whenever either wallpaper changes; remembered once applied. */
    key: `wp:${homePhoto ?? home.id}:${lockPhoto ?? lock.id}`,
    /** Gradient colors (also the backdrop while a photo loads). */
    home: home.colors,
    lock: lock.colors,
    /** A chosen photo (file:// URI) instead of the gradient, or null. */
    homePhoto,
    lockPhoto,
  };
}

export type ResolvedWallpapers = ReturnType<typeof resolveWallpapers>;
