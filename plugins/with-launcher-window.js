const { withAndroidStyles } = require('expo/config-plugins');

/**
 * A home screen must never open on a white splash, and must never show the phone's own wallpaper for a moment before
 * it has drawn (seen on ColorOS on the way back from an app). The window behind the app is a plain dark colour.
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
        set(style, 'android:windowBackground', '#FF22304A');
        set(style, 'android:windowShowWallpaper', 'false');
        // The window reaches under the camera cut-out. Without this, some phones (ColorOS) leave a flat band of
        // wallpaper colour above the app.
        set(style, 'android:windowLayoutInDisplayCutoutMode', 'shortEdges');
      }
    }
    return cfg;
  });
};
