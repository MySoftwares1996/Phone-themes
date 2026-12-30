import * as Updates from 'expo-updates';
import { useRef, useState } from 'react';

import { askToConfirm } from '../../confirm';
import { feel } from '../../design/feel';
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
import { Card, Footer, Row, TINTS } from './ui';

const dayOf = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });

/** The short word on the Settings row. */
export const savedWords = () => (lastSaved() ? dayOf(lastSaved()) : 'Not saved yet');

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
      const done = await saveTextFile(name, JSON.stringify(file), !lastSaved());
      if (!done) return;
      markSaved(file.savedAt);
      feel('done');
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
        <Card icons>
          <Row title={said.title} subtitle={said.detail} icon={said.ok ? 'checkmark' : 'alert'} tint={said.ok ? TINTS.green : TINTS.orange} />
        </Card>
      )}
      <Card icons>
        <Row title="Save my things" subtitle="Into one file, in a folder you choose" icon="download" tint={TINTS.blue} onPress={save} chevron />
        <Row title="Restore" subtitle="From a file you saved before" icon="arrow-undo" tint={TINTS.green} onPress={restore} chevron />
      </Card>
      <Footer>The file has your notes, widgets, app groups and all settings. Widgets from other apps and your photos are not in it.</Footer>
      <Footer>Keep it where only you can open it: your notes, weight and emergency card are in it.</Footer>
    </>
  );
}
