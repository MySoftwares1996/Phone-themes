import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import * as Updates from 'expo-updates';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { feel } from '../../design/feel';
import { SoftPressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { allowCalls, dialOf, loadEmergency } from '../../emergency';
import { themed } from '../../pixel/md';
import { lastSaved, markSaved, partNames } from '../../support/backup';
import { noted } from '../../support/errorLog';
import { pickTextFile, saveTextFile } from '../../support/files';
import {
  applyWholeBackup,
  makeWholeBackup,
  PARTS,
  partsIn,
  phoneSources,
  readWholeBackup,
  type PartId,
  type Sources,
  type WholeBackup,
} from '../../support/wholeBackup';
import { Card, Footer, Heading, Hero, Row, SwitchRow, TINTS, type IconName } from './ui';

const dayOf = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** The short word on the Settings row. */
export const savedWords = () => (lastSaved() ? dayOf(lastSaved()).replace(/,? \d{4}$/, '') : 'Not saved yet');

/** Parts a person would rather not have back by themselves, as the owner asked: they start switched off. */
const OFF_AT_FIRST: PartId[] = ['messages', 'keyboard'];

/** The theme's folder as its photos are named in its settings (Expo's older file module names it so). */
function folder(): string | null {
  const old = requireOptionalNativeModule<{ documentDirectory?: string }>('ExponentFileSystem')?.documentDirectory;
  const uri = old || Paths?.document?.uri;
  return uri ? uri.replace(/\/?$/, '/') : null;
}

function sources(): Sources {
  const at = folder();
  return phoneSources(at, {
    read: (name) => {
      try {
        const f = new File(`${at}${name}`);
        if (!f.exists) return null;
        return { base64: f.base64Sync(), size: f.size ?? 0 };
      } catch (e) {
        noted('Backup')(e);
        return null;
      }
    },
    write: async (name, base64) => {
      try {
        await new File(`${at}${name}`).write(base64, { encoding: 'base64' });
      } catch (e) {
        noted('Backup')(e);
      }
    },
  });
}

const sizeOf = (text: string) => {
  const mb = text.length / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(text.length / 1024))} KB`;
};

type Step =
  | { at: 'start' }
  | { at: 'choose'; file: WholeBackup; size: string; can: PartId[]; on: PartId[] }
  | { at: 'done'; back: PartId[]; not: PartId[] };

function PartRow({ id, right }: { id: PartId; right?: { on: boolean; set: (on: boolean) => void } }) {
  const p = PARTS.find((x) => x.id === id)!;
  const icon = p.icon as IconName;
  return right ? (
    <SwitchRow title={p.title} subtitle={p.subtitle} icon={icon} tint={p.tint} value={right.on} onValueChange={right.set} />
  ) : (
    <Row title={p.title} subtitle={p.subtitle} icon={icon} tint={p.tint} />
  );
}

function Big({ label, onPress, busy }: { label: string; onPress: () => void; busy?: boolean }) {
  return (
    <SoftPressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} style={[styles.go, busy && styles.busy]}>
      <Text style={styles.goText}>{label}</Text>
    </SoftPressable>
  );
}

/** Settings → Backup and Restore: the whole app in one file, and the way back from it, part by part. */
export function SaveRestore() {
  const [step, setStep] = useState<Step>({ at: 'start' });
  const [said, setSaid] = useState<{ title: string; detail: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // One thing at a time: a second tap while Android's own screen is coming up does nothing.
  const going = useRef(false);
  const once = async (what: () => Promise<void>, failed: string) => {
    if (going.current) return;
    going.current = true;
    setBusy(true);
    try {
      await what();
    } catch (e) {
      noted('SaveRestore')(e);
      setSaid({ title: failed, detail: 'Nothing on the phone was changed. Try again.', ok: false });
    } finally {
      going.current = false;
      setBusy(false);
    }
  };

  const save = () =>
    once(async () => {
      setSaid(null);
      const now = new Date();
      const file = await makeWholeBackup(now, sources());
      const two = (n: number) => String(n).padStart(2, '0');
      const name = `Phone Themes backup ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
      const text = JSON.stringify(file);
      const done = await saveTextFile(name, text, !lastSaved());
      if (!done) return;
      markSaved(file.savedAt);
      feel('done');
      const left = file.left ? `\nLeft out, as it is damaged: ${partNames(file.left)}` : '';
      setSaid({ title: 'Backed up', detail: `${name} (${sizeOf(text)})\nin ${done.folder}${left}`, ok: !file.left });
    }, 'Could not save there');

  const open = () =>
    once(async () => {
      setSaid(null);
      const text = await pickTextFile();
      if (text == null) return;
      const file = readWholeBackup(text);
      if (!file) {
        setSaid({ title: 'That file cannot be used', detail: 'It is not a Phone Themes backup, or it is damaged. Nothing was changed.', ok: false });
        return;
      }
      const can = partsIn(file);
      setStep({ at: 'choose', file, size: sizeOf(text), can, on: can.filter((p) => !OFF_AT_FIRST.includes(p)) });
    }, 'Could not open that file');

  const restore = (file: WholeBackup, can: PartId[], on: PartId[]) =>
    once(async () => {
      const back = await applyWholeBackup(file, on, sources());
      // An emergency card that came back switched on: its calls are allowed now, while the phone is unlocked.
      if (back.includes('health')) {
        const card = loadEmergency();
        if (card.on && dialOf(card)) await allowCalls();
      }
      feel('done');
      setStep({ at: 'done', back, not: can.filter((p) => !back.includes(p)) });
    }, 'Could not restore');

  const restart = () =>
    Updates.reloadAsync().catch((e) => {
      noted('SaveRestore')(e);
      setSaid({ title: 'Restored', detail: 'Close the app and open it again to see it.', ok: true });
    });

  const note = said && (
    <Card icons>
      <Row title={said.title} subtitle={said.detail} icon={said.ok ? 'checkmark' : 'alert'} tint={said.ok ? TINTS.green : TINTS.orange} />
    </Card>
  );

  if (step.at === 'choose') {
    const { file, size, can, on } = step;
    const all = on.length === can.length;
    const set = (id: PartId, yes: boolean) => setStep({ ...step, on: yes ? [...on, id] : on.filter((p) => p !== id) });
    return (
      <>
        {note}
        <Card icons>
          <Row
            title="Phone Themes backup"
            subtitle={`${dayOf(file.savedAt)}, ${timeOf(file.savedAt)} · ${can.length} parts · ${size}`}
            icon="document-text"
            tint={TINTS.grey}
            value="Change"
            onPress={open}
          />
        </Card>
        <Heading>Choose what comes back</Heading>
        <Card icons>
          {can.map((id) => (
            <PartRow key={id} id={id} right={{ on: on.includes(id), set: (yes) => set(id, yes) }} />
          ))}
        </Card>
        <Card icons>
          <Row title={all ? 'Select none' : 'Select all'} icon="checkmark-done" tint={TINTS.blue} onPress={() => setStep({ ...step, on: all ? [] : can })} />
        </Card>
        <Footer>Parts that are switched off stay exactly as they are now.</Footer>
        <View style={styles.foot}>
          <Big
            label={busy ? 'Restoring…' : on.length ? `Restore ${on.length} of ${can.length}` : 'Choose at least one'}
            busy={busy || !on.length}
            onPress={() => restore(file, can, on)}
          />
        </View>
        <Row title="Cancel" icon="close" tint={TINTS.grey} onPress={() => setStep({ at: 'start' })} />
      </>
    );
  }

  if (step.at === 'done') {
    return (
      <>
        {note}
        <Hero icon="checkmark" tint={TINTS.green} title="Restored" note={`${step.back.length} of ${step.back.length + step.not.length} parts are back.`} />
        <View style={styles.foot}>
          <Big label="Restart the theme" onPress={restart} />
        </View>
        <Heading>Restored</Heading>
        <Card icons>{step.back.length ? step.back.map((id) => <PartRow key={id} id={id} />) : <Row title="Nothing" />}</Card>
        <Heading>Not restored (left as it is now)</Heading>
        <Card icons>{step.not.length ? step.not.map((id) => <PartRow key={id} id={id} />) : <Row title="Nothing: all came back" />}</Card>
      </>
    );
  }

  return (
    <>
      <Hero
        icon="cloud-download"
        tint={TINTS.blue}
        title="Back up the whole app"
        note={`Every setting of every part, in one file, in a folder you choose.\nLast backup: ${lastSaved() ? `${dayOf(lastSaved())}, ${timeOf(lastSaved())}` : 'never'}`}
      />
      <View style={styles.foot}>
        <Big label={busy ? 'Backing up…' : 'Back up now'} busy={busy} onPress={save} />
      </View>
      {note}
      <Card icons>
        <Row title="Restore" subtitle="From a backup file" icon="arrow-undo" tint={TINTS.green} onPress={open} chevron />
      </Card>
      <Heading>What goes into it</Heading>
      <Card icons>
        {PARTS.map((p) => (
          <PartRow key={p.id} id={p.id} />
        ))}
      </Card>
      <Footer>Wallpaper and lock screen photos go inside the file too. Your messages, calls and contacts themselves are not in it: Android keeps those.</Footer>
      <Footer>Keep it where only you can open it: your notes, weight, emergency card and blocked numbers are in it.</Footer>
    </>
  );
}

const styles = themed(() => ({
  foot: { paddingHorizontal: 16, paddingVertical: 10 },
  go: { minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: '#0A84FF' },
  busy: { opacity: 0.55 },
  goText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
}));
