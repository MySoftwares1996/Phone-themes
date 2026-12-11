import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../theme/ThemeContext';

/**
 * Checks EAS Update for a new over-the-air bundle on launch. When one has been
 * downloaded, shows a small banner so the user can restart into it.
 */
export function UpdateBanner() {
  const theme = useTheme();
  const { isUpdateAvailable, isUpdatePending } = Updates.useUpdates();

  useEffect(() => {
    if (!Updates.isEnabled || __DEV__) return;
    Updates.checkForUpdateAsync()
      .then((result) => (result.isAvailable ? Updates.fetchUpdateAsync() : undefined))
      .catch(() => {
        // Offline or update server unreachable — try again next launch.
      });
  }, []);

  useEffect(() => {
    if (isUpdateAvailable && !isUpdatePending && Updates.isEnabled && !__DEV__) {
      Updates.fetchUpdateAsync().catch(() => {});
    }
  }, [isUpdateAvailable, isUpdatePending]);

  if (!isUpdatePending) return null;

  return (
    <Pressable
      onPress={() => Updates.reloadAsync()}
      style={[styles.banner, { backgroundColor: theme.colors.accent }]}
    >
      <Text style={styles.text}>A new theme update is ready — tap to apply</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 20,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  text: { color: '#0B1B2B', fontWeight: '600', textAlign: 'center' },
});
