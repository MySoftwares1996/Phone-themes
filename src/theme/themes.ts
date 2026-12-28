/** The launcher's one look. Screens read it through useTheme, so a part of a screen can change the text colours. */
export type LauncherTheme = {
  colors: {
    text: string;
    textMuted: string;
  };
};

export const theme: LauncherTheme = {
  colors: {
    text: '#FFFFFF',
    textMuted: 'rgba(255,255,255,0.7)',
  },
};
