const { withMainActivity } = require('expo/config-plugins');

const MARK = 'Paused out of order';

/**
 * The home screen (MainActivity) shares one React Native engine with the Phone app and the control centre.
 * Android can show one of them before the other has finished pausing, and React Native then stops the
 * launcher on its strict "pausing an activity that is not the current one" check. That order is harmless,
 * so MainActivity skips the check instead of crashing (DialerActivity and ControlCenterActivity do the same).
 */
module.exports = function withSafePause(config) {
  return withMainActivity(config, (cfg) => {
    const src = cfg.modResults.contents;
    if (cfg.modResults.language !== 'kt' || src.includes(MARK)) return cfg;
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
