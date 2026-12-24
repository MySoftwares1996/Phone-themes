import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { InstalledApp } from '../../modules/launcher-kit';
import { GROUP_NAMES, groupName } from '../appGroups';
import { closeAppMenu, moveApp, useAppMenu, useGroupMoves } from '../appMenu';
import { ui } from '../design/controls';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { launchIntent } from '../launch';
import { ink, useLightScheme } from '../pixel/md';
import { noted } from '../support/errorLog';
import { openApp } from './InstalledAppIcon';

type IconName = ComponentProps<typeof Ionicons>['name'];

function Row({ icon, label, detail, onPress }: { icon: IconName; label: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [ui.row, styles.row, pressed && ui.pressed]}>
      <View style={styles.flex}>
        <Text style={ui.item}>{label}</Text>
        {detail ? <Text style={ui.body}>{detail}</Text> : null}
      </View>
      <Ionicons name={icon} size={20} color={ink.muted} />
    </Pressable>
  );
}

function Menu({ app, onDone }: { app: InstalledApp; onDone: () => void }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const moves = useGroupMoves();
  const [choosing, setChoosing] = useState(false);
  const automatic = groupName(app);
  const current = moves[app.packageName] ?? automatic;
  // A cloned or work app: the phone's page would be the original app's, so it is not offered here.
  const own = !app.packageName.includes('@');
  const appInfo = () => {
    onDone();
    launchIntent('android.settings.APPLICATION_DETAILS_SETTINGS', { data: `package:${app.packageName}` }).catch(noted('AppMenu'));
  };
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => (choosing ? setChoosing(false) : onDone())}>
      <Pressable style={[StyleSheet.absoluteFill, ui.scrim]} onPress={onDone} accessibilityLabel="Close" />
      <View style={styles.wrap} pointerEvents="box-none">
        <View style={[ui.dialog, styles.menu]}>
          <Text numberOfLines={1} style={[ui.title, styles.title]}>
            {choosing ? `Move ${app.label} to` : app.label}
          </Text>
          {choosing ? (
            <ScrollView style={styles.list}>
              {GROUP_NAMES.map((name) => (
                <Row
                  key={name}
                  icon={name === current ? 'checkmark-circle' : 'ellipse-outline'}
                  label={name}
                  onPress={() => {
                    // Its own group again: nothing to remember.
                    moveApp(app.packageName, name === automatic ? null : name);
                    onDone();
                  }}
                />
              ))}
            </ScrollView>
          ) : (
            <>
              <Row
                icon="open-outline"
                label="Open"
                onPress={() => {
                  onDone();
                  openApp(app.packageName);
                }}
              />
              <Row icon="folder-outline" label="Move to group" detail={`Now in ${current}`} onPress={() => setChoosing(true)} />
              {own && <Row icon="information-circle-outline" label="App info" onPress={appInfo} />}
              {own && <Row icon="trash-outline" label="Uninstall" detail="Opens App info: tap Uninstall there" onPress={appInfo} />}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** What holding an app shows. Drawn once, over everything else. */
export function AppMenu() {
  const app = useAppMenu();
  return app ? <Menu key={app.packageName} app={app} onDone={closeAppMenu} /> : null;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xxl, paddingVertical: space.xxl },
  menu: { paddingBottom: space.sm, maxHeight: '85%' },
  title: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  list: { flexShrink: 1 },
  row: { paddingVertical: space.sm },
  flex: { flex: 1 },
});
