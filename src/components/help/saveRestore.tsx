import * as Updates from 'expo-updates';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { feel } from '../../design/feel';
import { SoftPressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { LauncherKit } from '../../../modules/launcher-kit';
import { Native as Dialer } from '../../dialer/native';
import { allowCalls, dialOf, loadEmergency } from '../../emergency';
import { themed } from '../../pixel/md';
import { useKept } from '../../settings/kept';
import { AUTO_KEY, backUpToFolder, EVERY, EVERY_NAMES, fileName, KEEPS, LAST_KEY, readAuto, readLast, saveAuto, savedNow } from '../../support/autoBackup';
import { listBackups, readBackup, type FolderFile } from '../../support/backupFolder';
import { lastSaved, markSaved, partNames } from '../../support/backup';
import { noted } from '../../support/errorLog';
import { sources } from '../../support/backupSources';
import { pickFolder, pickTextFile, saveTextFile } from '../../support/files';
import {
  applyWholeBackup,
  makeWholeBackup,
  PARTS,
  partsIn,
  readWholeBackup,
  type PartId,
  type WholeBackup,
} from '../../support/wholeBackup';
import { Choice } from './choice';
import { Card, Footer, Heading, Hero, Row, SwitchRow, TINTS, type IconName } from './ui';

const dayOf = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** The short word on the Settings row. */
export const savedWords = () => (lastSaved() ? dayOf(lastSaved()).replace(/,? \d{4}$/, '') : 'Not saved yet');

/** Parts a person would rather not have back by themselves, as the owner asked: they start switched off. */
const OFF_AT_FIRST: PartId[] = ['messages', 'keyboard'];

const sizeOf = (text: string | number) => {
  const n = typeof text === 'number' ? text : text.length;
  const mb = n / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
};

type Step =
  | { at: 'start' }
  | { at: 'list'; files: FolderFile[] }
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

/** Settings → Backup and Restore: the whole app in one file, by itself into a folder of the person's, and the way back, part by part. */
export function SaveRestore() {
  const [step, setStep] = useState<Step>({ at: 'start' });
  const [said, setSaid] = useState<{ title: string; detail: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const auto = readAuto(useKept(AUTO_KEY));
  const last = readLast(useKept(LAST_KEY));
  // One thing at a time: a second tap while Android's or Google's own screen is coming up does nothing.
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

  /** The folder for the automatic backups, picked once; Android keeps the app's right to it. */
  const chooseFolder = async () => {
    const f = await pickFolder(!auto.folder);
    if (!f) return null;
    saveAuto({ folder: f.uri, place: f.name });
    return f.uri;
  };
  const changeFolder = () =>
    once(async () => {
      setSaid(null);
      await chooseFolder();
    }, 'Could not use that folder');

  const switchAuto = (on: boolean) => {
    if (!on) return saveAuto({ on: false });
    if (auto.folder) return saveAuto({ on: true });
    void once(async () => {
      if (await chooseFolder()) saveAuto({ on: true });
    }, 'Could not use that folder');
  };

  /** Into the backup folder; the first time Android asks which one that is. */
  const backUpNow = () =>
    once(async () => {
      setSaid(null);
      const folder = auto.folder ?? (await chooseFolder());
      if (!folder) return;
      const done = await backUpToFolder(folder);
      await savedNow();
      feel('done');
      const left = done.left ? `\nLeft out, as it is damaged: ${partNames(done.left)}` : '';
      setSaid({ title: 'Backed up', detail: `${done.name} (${sizeOf(done.size)})\nin ${readAuto().place ?? 'your folder'}${left}`, ok: !done.left });
    }, 'Could not back up');

  const toFolder = async () => {
    const now = new Date();
    const file = await makeWholeBackup(now, sources());
    const name = fileName(now);
    const text = JSON.stringify(file);
    const done = await saveTextFile(name, text, !lastSaved());
    if (!done) return;
    markSaved(file.savedAt);
    feel('done');
    const left = file.left ? `\nLeft out, as it is damaged: ${partNames(file.left)}` : '';
    setSaid({ title: 'Backed up', detail: `${name} (${sizeOf(text)})\nin ${done.folder}${left}`, ok: !file.left });
  };
  const saveCopy = () =>
    once(async () => {
      setSaid(null);
      await toFolder();
    }, 'Could not save there');

  const share = () =>
    once(async () => {
      setSaid(null);
      const now = new Date();
      const text = JSON.stringify(await makeWholeBackup(now, sources()));
      await Dialer.shareBackup(fileName(now), text);
    }, 'Could not share it');

  const choose = (text: string) => {
    const file = readWholeBackup(text);
    if (!file) {
      setSaid({ title: 'That file cannot be used', detail: 'It is not a Phone Themes backup, or it is damaged. Nothing was changed.', ok: false });
      return;
    }
    const can = partsIn(file);
    setStep({ at: 'choose', file, size: sizeOf(text), can, on: can.filter((p) => !OFF_AT_FIRST.includes(p)) });
  };

  const open = () =>
    once(async () => {
      setSaid(null);
      const text = await pickTextFile();
      if (text != null) choose(text);
    }, 'Could not open that file');

  const fromFolder = () =>
    once(async () => {
      setSaid(null);
      const folder = auto.folder ?? (await chooseFolder());
      if (folder) setStep({ at: 'list', files: listBackups(folder) });
    }, 'Could not open the backup folder');

  const pickFromFolder = (f: FolderFile) =>
    once(async () => {
      setSaid(null);
      choose(await readBackup(f.uri));
    }, 'Could not load that backup');

  /** Android's (or Google's) own backup page; Android's Settings where neither is there. */
  const androidBackup = () => {
    for (const action of ['com.google.android.gms.backup.ACTION_BACKUP_SETTINGS', 'android.settings.SETTINGS']) {
      try {
        LauncherKit?.startScreen?.(action, null, null, 0);
        return;
      } catch {
        // The next one.
      }
    }
  };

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
            onPress={() => setStep({ at: 'start' })}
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

  if (step.at === 'list') {
    return (
      <>
        {note}
        <Heading>{`Your backups in ${auto.place ?? 'your folder'}`}</Heading>
        <Card icons>
          {step.files.length ? (
            step.files.map((f) => (
              <Row
                key={f.uri}
                title="Phone Themes backup"
                subtitle={`${dayOf(f.at)}, ${timeOf(f.at)}`}
                value={sizeOf(f.size)}
                icon="document-text"
                tint={TINTS.yellow}
                onPress={() => pickFromFolder(f)}
              />
            ))
          ) : (
            <Row title="No backups in this folder yet" subtitle="Back up now, or switch on Automatic backup" icon="folder-open" tint={TINTS.grey} />
          )}
        </Card>
        <Footer>Tap one: then you choose which parts come back.</Footer>
        <Row title="Back" icon="chevron-back" tint={TINTS.grey} onPress={() => setStep({ at: 'start' })} />
      </>
    );
  }

  const latest = last;
  return (
    <>
      {note}
      <Heading>Status</Heading>
      <Card icons>
        <SwitchRow title="Automatic backup" subtitle="A new backup file by itself" icon="sync" tint={TINTS.green} value={auto.on && !!auto.folder} onValueChange={switchAuto} />
        <Row title="Save to" value={auto.place ?? 'Choose a folder'} icon="folder" tint={TINTS.yellow} chevron onPress={changeFolder} />
        <Choice title="Keep last" icon="layers" tint={TINTS.violet} options={KEEPS} value={auto.keep} name={(n) => `${n} backups`} onChange={(keep) => saveAuto({ keep })} />
        <Choice title="Back up" icon="time" tint={TINTS.orange} options={EVERY} value={auto.every} name={(e) => EVERY_NAMES[e]} onChange={(every) => saveAuto({ every })} />
        <Row title="Latest file" subtitle={latest ? latest.name : 'None yet'} icon="document-text" tint={TINTS.grey} />
        <Row title="Last backup" value={lastSaved() ? `${dayOf(lastSaved())}, ${timeOf(lastSaved())}` : 'Never'} icon="checkmark-circle" tint={TINTS.teal} />
      </Card>
      <Footer>{`You pick the folder once. Each backup is a new file there; only the newest ${auto.keep} stay.${auto.every === 'change' ? ' Changes made within a minute go into one file.' : ''}`}</Footer>

      <Heading>Google account</Heading>
      <Card icons>
        <Row
          title="Android's Google backup"
          subtitle="Android copies the theme's settings to your Google account by itself. They come back when the app is installed again."
          value="On"
          icon="logo-google"
          tint={TINTS.blue}
        />
        <Row title="Open Android's backup settings" icon="open-outline" tint={TINTS.blue} chevron onPress={androidBackup} />
      </Card>
      <Footer>{"It runs when Android's own backup is switched on, usually at night, on Wi-Fi and charging. It brings everything back at once, not part by part."}</Footer>

      <Heading>Back up</Heading>
      <Card icons>
        <Row title={busy ? 'Backing up…' : 'Back up now'} subtitle={auto.place ? `Into ${auto.place}` : 'Into a folder you choose'} value={`${PARTS.length} parts`} icon="cloud-upload" tint={TINTS.blue} onPress={backUpNow} />
        <Row title="Save a copy…" subtitle="To another folder" icon="download" tint={TINTS.blue} onPress={saveCopy} chevron />
        {Dialer.canShareBackup() && <Row title="Share backup…" subtitle="Save to Drive, WhatsApp, Gmail…" icon="share-social" tint={TINTS.blue} onPress={share} chevron />}
      </Card>

      <Heading>Restore</Heading>
      <Card icons>
        <Row title="Restore from your folder…" subtitle="Pick one of your backups" icon="folder-open" tint={TINTS.green} onPress={fromFolder} chevron />
        <Row title="Restore from file…" subtitle="From a backup file" icon="arrow-undo" tint={TINTS.green} onPress={open} chevron />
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
