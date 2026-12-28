import Ionicons from '@expo/vector-icons/Ionicons';
import { themed } from '../../pixel/md';
import * as Updates from 'expo-updates';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { askToConfirm } from '../../confirm';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { allowCalls, dialOf, loadEmergency } from '../../emergency';
import {
  applyBackup,
  hasOtherAppWidgets,
  lastSaved,
  makeBackup,
  markSaved,
  partNames,
  readBackup,
  summaryOf,
  type Backup,
} from '../../support/backup';
import { noted } from '../../support/errorLog';
import { pickTextFile, saveTextFile } from '../../support/files';
import { Tile, TileGrid } from './tiles';
import { Card, DIM, Heading, INK, Row, styles, TINTS } from './ui';

const dayOf = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });

/** The short word on the Settings row. */
export const savedWords = () => (lastSaved() ? dayOf(lastSaved()) : 'Not saved');

const IN_IT = ['Notes, weight log, countdowns', 'Widgets and app icons', 'Your app groups', 'Theme, home and lock screen settings'];
const NOT_IN_IT = ['Widgets from other apps', 'Your wallpaper photo'];

function List({ items, icon, color }: { items: string[]; icon: 'checkmark' | 'close'; color: string }) {
  return (
    <View style={[styles.card, local.list]}>
      {items.map((item) => (
        <View key={item} style={local.item}>
          <Ionicons name={icon} size={16} color={color} />
          <Text style={local.words}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** Settings → Save and restore: one file with everything a person typed or set, and the way back from it. */
export function SaveRestore() {
  const [said, setSaid] = useState<{ title: string; detail: string; ok: boolean } | null>(null);
  // One picker at a time: a second tap while Android's own screen is coming up does nothing.
  const busy = useRef(false);
  const once = async (what: () => Promise<void>, failed: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await what();
    } catch (e) {
      noted('SaveRestore')(e);
      setSaid({ title: failed, detail: 'Nothing on the phone was changed. Try again.', ok: false });
    } finally {
      busy.current = false;
    }
  };

  const save = () =>
    once(async () => {
      const now = new Date();
      const file = makeBackup(now);
      const two = (n: number) => String(n).padStart(2, '0');
      const name = `Phone Themes ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
      const done = await saveTextFile(name, JSON.stringify(file));
      if (!done) return;
      markSaved(file.savedAt);
      const left = file.left ? `\nLeft out, as it is damaged: ${partNames(file.left)}` : '';
      setSaid({ title: 'Saved', detail: `${name}\nin ${done.folder}${left}`, ok: !file.left });
    }, 'Could not save there');

  const restoreFrom = async (file: Backup) => {
    try {
      applyBackup(file);
    } catch (e) {
      noted('SaveRestore')(e);
      setSaid({ title: 'Could not restore', detail: 'Try the same file again.', ok: false });
      return;
    }
    // An emergency card that came back switched on: its calls are allowed now, while the phone is unlocked.
    const card = loadEmergency();
    if (card.on && dialOf(card)) await allowCalls();
    // Everything on screen is read again from the start.
    Updates.reloadAsync().catch((e) => {
      noted('SaveRestore')(e);
      setSaid({ title: 'Restored', detail: 'Close the app and open it again to see it.', ok: true });
    });
  };

  const restore = () =>
    once(async () => {
      setSaid(null);
      const text = await pickTextFile();
      if (text == null) return;
      const file = readBackup(text);
      if (!file) {
        setSaid({ title: 'That file cannot be used', detail: 'It is not a Phone Themes save, or it is damaged. Nothing was changed.', ok: false });
        return;
      }
      askToConfirm({
        title: 'Replace your things?',
        body: `This file was saved on ${dayOf(file.savedAt)}: ${summaryOf(file)}.\n\nIt replaces what is on the phone. Notes, weights and cards it does not have are kept.${
          hasOtherAppWidgets() ? ' Widgets from other apps move to a screen of their own.' : ''
        }`,
        action: 'Restore',
        onYes: () => restoreFrom(file),
      });
    }, 'Could not open that file');

  return (
    <>
      {said && (
        <Card>
          <Row title={said.title} subtitle={said.detail} icon={said.ok ? 'checkmark' : 'alert'} tint={said.ok ? TINTS.green : TINTS.orange} />
        </Card>
      )}
      <TileGrid>
        <Tile title="Save my things" subtitle="You choose the folder" icon="download" tint={TINTS.blue} onPress={save} />
        <Tile title="Restore" label="Restore from a file" subtitle="You pick a saved file" icon="arrow-undo" tint={TINTS.green} onPress={restore} />
      </TileGrid>
      <Heading>In the saved file</Heading>
      <List items={IN_IT} icon="checkmark" color={TINTS.green} />
      <Heading>Not in it</Heading>
      <List items={NOT_IN_IT} icon="close" color={TINTS.grey} />
      <Text style={local.note}>The file holds your private notes, weight and emergency card. Keep it where only you can open it.</Text>
    </>
  );
}

const local = themed(() => ({
  list: { paddingVertical: space.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6 },
  words: { flex: 1, color: INK, fontSize: 14.5 },
  note: { color: DIM, fontSize: 12.5, lineHeight: 18, paddingHorizontal: space.lg },
}));
