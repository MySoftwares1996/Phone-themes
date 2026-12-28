const { withGradleProperties } = require('expo/config-plugins');

/**
 * Builds the app for Android 17 (API 37). Expo's Gradle setup reads `android.targetSdkVersion` from gradle.properties
 * (the same property expo-build-properties writes), so this one line is all it takes. Android 17's changes for apps
 * that target it are listed in the notes in pending/README.md; the ones that touch this app are handled in the code.
 */
const TARGET = '37';

module.exports = function withTargetSdk(config) {
  return withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;
    const i = props.findIndex((p) => p.type === 'property' && p.key === 'android.targetSdkVersion');
    if (i >= 0) props[i].value = TARGET;
    else props.push({ type: 'property', key: 'android.targetSdkVersion', value: TARGET });
    return cfg;
  });
};
