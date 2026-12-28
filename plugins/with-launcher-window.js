const { withAndroidStyles } = require('expo/config-plugins');

/**
 * A home screen must never open on a white splash, nor show the phone's wallpaper before the theme. The window behind
 * the app is the home screen's own dark colour, so there is a home screen from the first frame, before the
 * JavaScript has drawn anything.
 */
module.exports = function withLauncherWindow(config) {
  return withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults.resources.style ?? [];
    const set = (style, name, value) => {
      style.item = (style.item ?? []).filter((i) => i.$.name !== name);
      style.item.push({ $: { name }, _: value });
    };
    for (const style of styles) {
      if (style.$.name === 'Theme.App.SplashScreen' || style.$.name === 'AppTheme') {
        // The launcher's own colour behind the app, not the phone's wallpaper: coming back to the home screen
        // shows the theme's colour at once, never the wallpaper first.
        set(style, 'android:windowBackground', '#1E2A3A'); // HOME_BACKGROUND's first colour, the theme the home screen starts with
        set(style, 'android:windowShowWallpaper', 'false');
        // The window reaches under the camera cut-out. Without this, some phones (ColorOS) leave a flat band of
        // wallpaper colour above the app.
        set(style, 'android:windowLayoutInDisplayCutoutMode', 'shortEdges');
      }
    }
    return cfg;
  });
};
