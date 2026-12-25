const { withMainActivity } = require('expo/config-plugins');

const MARK = 'Paused out of order';

/**
 * React Native stops the app when Android pauses a screen that is not the one it counts as current ("pausing an
 * activity that is not the current one"). For a home screen, which Android can restart at any time, that order is
 * harmless, so MainActivity skips the check instead of crashing.
 */
module.exports = function withSafePause(config) {
  return withMainActivity(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (cfg.modResults.language !== 'kt' || src.includes(MARK)) return cfg;
    // Expo calls the delegate's onPause from a coroutine, where a catch round the screen's own onPause never sees
    // the error: it has to be caught in the delegate itself.
    const guarded = src.replace(
      /(object : DefaultReactActivityDelegate\([^)]*\))\s*\{\s*\}/,
      `$1 {
            override fun onPause() {
              try {
                super.onPause()
              } catch (e: AssertionError) {
                android.util.Log.w("PhoneThemes", "${MARK}: \${e.message}")
              }
            }
          }`,
    );
    if (guarded === src) throw new Error('with-safe-pause: the activity delegate was not found in MainActivity');
    src = guarded;
    const end = src.lastIndexOf('}');
    cfg.modResults.contents = `${src.slice(0, end)}
  override fun onPause() {
    try {
      super.onPause()
    } catch (e: AssertionError) {
      android.util.Log.w("PhoneThemes", "${MARK}: \${e.message}")
    }
  }
${src.slice(end)}`;
    return cfg;
  });
};
