const { withAndroidStyles } = require('expo/config-plugins');

/**
 * A home screen must never open on a white splash. The window behind the app
 * is transparent and shows the phone's wallpaper (which the launcher sets to
 * its theme), so the home screen looks right from the first frame, before the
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
        set(style, 'android:windowBackground', '@android:color/transparent');
        set(style, 'android:windowShowWallpaper', 'true');
        // The window reaches under the camera cut-out even while the status bar is hidden (the home hides it for
        // its own row). Without this, some phones (ColorOS) leave a flat band of wallpaper colour above the app.
        set(style, 'android:windowLayoutInDisplayCutoutMode', 'shortEdges');
      }
    }
    return cfg;
  });
};
