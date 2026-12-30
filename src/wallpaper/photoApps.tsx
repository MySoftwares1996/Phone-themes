import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { SmallIcon } from '../components/help/AppList';
import { askChoice } from '../components/help/choice';
import { noted } from '../support/errorLog';

/**
 * The gallery app to take photos from: its package, '' for the phone's file page, or null when the question was closed.
 * It is asked only where there are several; the one there is opens straight away.
 */
export async function askPhotoApp(many: boolean): Promise<string | null> {
  if (!LauncherKit?.pickPhotosAsync) return '';
  const apps = (await LauncherKit.getPhotoAppsAsync?.().catch(noted('photo apps'))) || [];
  if (apps.length < 2) return apps[0]?.packageName ?? '';
  return new Promise((resolve) => {
    let chosen: string | null = null;
    askChoice({
      title: many ? 'Choose photos from' : 'Choose a photo from',
      options: [
        ...apps.map(({ packageName, label }) => ({ name: label, picture: <View style={styles.icon}><SmallIcon packageName={packageName} /></View> })),
        { name: 'Files', picture: <View style={[styles.icon, styles.files]}><Ionicons name="folder" size={20} color="#FFFFFF" /></View> },
      ],
      at: -1,
      onPick: (i) => {
        chosen = apps[i]?.packageName ?? '';
      },
      // The sheet is away before the gallery comes: it would still stand there on the way back.
      onGone: () => resolve(chosen),
    });
  });
}

const styles = StyleSheet.create({
  icon: { marginRight: 4 },
  files: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#8E8E93' },
});
