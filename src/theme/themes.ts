/** The launcher's one look. Screens read it through useTheme, so a part of a screen can change the text colours. */
export type LauncherTheme = {
  colors: {
    text: string;
    textMuted: string;
  };
  /** How round an app icon's corners are, as a share of its size (0.5 is a circle). */
  iconCorner: number;
};

export const theme: LauncherTheme = {
  colors: {
    text: '#FFFFFF',
    textMuted: 'rgba(255,255,255,0.7)',
  },
  iconCorner: 0.5,
};

/** The home screen's background, top to bottom. */
export const HOME_BACKGROUND = ['#1E2A3A', '#2E4057', '#4F6D7A'] as const;
