import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { feel } from '../../design/feel';
import { SoftPressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { Native as Dialer } from '../../dialer/native';
import { allowCalls, dialOf, loadEmergency } from '../../emergency';
import { themed } from '../../pixel/md';
import { useKept } from '../../settings/kept';
import { AUTO_KEY, backUpToDrive, EVERY, EVERY_NAMES, fileName, KEEPS, LAST_KEY, readAuto, readLast, saveAuto, savedNow } from '../../support/autoBackup';
import { lastSaved, markSaved, partNames } from '../../support/backup';
import { disconnectDrive, downloadBackup, driveAccount, driveBuiltIn, driveToken, FOLDER, listBackups, type DriveFile } from '../../support/drive';
import { noted } from '../../support/errorLog';
import { sources } from '../../support/backupSources';
import { pickTextFile, saveTextFile } from '../../support/files';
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
  | { at: 'drive' }
  | { at: 'list'; files: DriveFile[] }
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

/** Settings → Backup and Restore: the whole app in one file, by itself into Google Drive, and the way back, part by part. */
export function SaveRestore() {
  const [step, setStep] = useState<Step>({ at: 'start' });
  const [said, setSaid] = useState<{ title: string; detail: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const auto = readAuto(useKept(AUTO_KEY));
  const last = readLast(useKept(LAST_KEY));
  const [account, setAccount] = useState<string | null>(null);
  const drive = driveBuiltIn();
  const connected = drive && auto.drive;
  useEffect(() => {
    if (connected) driveAccount().then(setAccount).catch(noted('Backup'));
  }, [connected]);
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

  /** Google's own page: the account, and whether the theme may keep its backups in Drive. */
  const connect = () =>
    once(async () => {
      setSaid(null);
      if (!(await driveToken(true))) {
        setSaid({ title: 'Google Drive is not connected', detail: 'Google did not give its yes. Try again, or check that this phone has a Google account.', ok: false });
        return;
      }
      saveAuto({ drive: true });
      setAccount(await driveAccount());
      feel('done');
    }, 'Could not connect Google Drive');

  const disconnect = () =>
    once(async () => {
      await disconnectDrive();
      saveAuto({ drive: false, on: false });
      setAccount(null);
      setStep({ at: 'start' });
      setSaid({ title: 'Google Drive disconnected', detail: 'The backups already there stay in your Drive.', ok: true });
    }, 'Could not disconnect');

  const switchAuto = (on: boolean) => {
    if (on && !connected) return void connect().then(() => readAuto().drive && saveAuto({ on: true }));
    saveAuto({ on });
  };

  /** To Drive when it is connected; else into a folder the person picks. */
  const backUpNow = () =>
    once(async () => {
      setSaid(null);
      if (connected) {
        const done = await backUpToDrive();
        await savedNow();
        feel('done');
        setSaid({ title: 'Backed up', detail: `${done.name} (${sizeOf(done.size)})\nin Google Drive, ${FOLDER}`, ok: true });
        return;
      }
      await toFolder();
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

  const fromDrive = () =>
    once(async () => {
      setSaid(null);
      if (!(await driveToken(true))) {
        setSaid({ title: 'Google Drive is not connected', detail: 'Connect it first, under Save to.', ok: false });
        return;
      }
      saveAuto({ drive: true });
      setStep({ at: 'list', files: await listBackups() });
    }, 'Could not reach Google Drive');

  const pickFromDrive = (f: DriveFile) =>
    once(async () => {
      setSaid(null);
      choose(await downloadBackup(f.id));
    }, 'Could not load that backup');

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
        <Heading>Your backups in Google Drive</Heading>
        <Card icons>
          {step.files.length ? (
            step.files.map((f) => (
              <Row
                key={f.id}
                title="Phone Themes backup"
                subtitle={`${dayOf(f.at)}, ${timeOf(f.at)}`}
                value={sizeOf(f.size)}
                icon="logo-google"
                tint={TINTS.blue}
                onPress={() => pickFromDrive(f)}
              />
            ))
          ) : (
            <Row title="No backups in Drive yet" subtitle="Back up now, or switch on Automatic backup" icon="cloud-outline" tint={TINTS.grey} />
          )}
        </Card>
        <Footer>Tap one: then you choose which parts come back.</Footer>
        <Row title="Back" icon="chevron-back" tint={TINTS.grey} onPress={() => setStep({ at: 'start' })} />
      </>
    );
  }

  if (step.at === 'drive') {
    return (
      <>
        {note}
        <Heading>Google Drive</Heading>
        <Card icons>
          {connected ? (
            <Row title="Google Drive" subtitle={account ?? 'Connected'} value="Connected" icon="logo-google" tint={TINTS.green} />
          ) : (
            <Row title="Connect Google Drive" subtitle="With the Google account of this phone" icon="logo-google" tint={TINTS.blue} onPress={connect} chevron />
          )}
          <Row title="Folder" value={FOLDER} icon="folder" tint={TINTS.yellow} />
          <SwitchRow title="Only on Wi-Fi" subtitle="Automatic backups wait for Wi-Fi" icon="wifi" tint={TINTS.cyan} value={auto.wifi} onValueChange={(wifi) => saveAuto({ wifi })} />
          {connected && <Row title="Disconnect" icon="log-out" tint={TINTS.red} danger onPress={disconnect} />}
        </Card>
        <Footer>Backups go straight into your Drive, also if this phone is lost. The theme sees only its own folder, nothing else in your Drive.</Footer>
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
        <SwitchRow
          title="Automatic backup"
          subtitle={drive ? 'A new backup file by itself' : 'Comes with the next APK'}
          icon="sync"
          tint={TINTS.green}
          value={auto.on && connected}
          onValueChange={drive ? switchAuto : () => setSaid({ title: 'Comes with the next APK', detail: 'Google Drive and automatic backups need the next APK. Until then, use Save a copy.', ok: false })}
        />
        <Row
          title="Save to"
          value={drive ? (connected ? 'Google Drive' : 'Not connected') : 'Next APK'}
          icon="logo-google"
          tint={TINTS.blue}
          chevron={drive}
          onPress={drive ? () => setStep({ at: 'drive' }) : undefined}
        />
        <Choice title="Keep last" icon="layers" tint={TINTS.violet} options={KEEPS} value={auto.keep} name={(n) => `${n} backups`} onChange={(keep) => saveAuto({ keep })} />
        <Choice title="Back up" icon="time" tint={TINTS.orange} options={EVERY} value={auto.every} name={(e) => EVERY_NAMES[e]} onChange={(every) => saveAuto({ every })} />
        <Row title="Latest file" subtitle={latest ? latest.name : 'None yet'} icon="document-text" tint={TINTS.grey} />
        <Row title="Last backup" value={lastSaved() ? `${dayOf(lastSaved())}, ${timeOf(lastSaved())}` : 'Never'} icon="checkmark-circle" tint={TINTS.teal} />
      </Card>
      <Footer>{`Each backup is a new file. Only the newest ${auto.keep} are kept; older ones are deleted by themselves.${auto.every === 'change' ? ' Changes made within a minute go into one file.' : ''}`}</Footer>

      <Heading>Back up</Heading>
      <Card icons>
        <Row title={busy ? 'Backing up…' : 'Back up now'} subtitle={connected ? 'Into Google Drive' : 'Into a folder you choose'} value={`${PARTS.length} parts`} icon="cloud-upload" tint={TINTS.blue} onPress={backUpNow} />
        <Row title="Save a copy…" subtitle="To any folder, or Google Drive" icon="download" tint={TINTS.blue} onPress={saveCopy} chevron />
        {Dialer.canShareBackup() && <Row title="Share backup…" subtitle="WhatsApp, Gmail, Nearby Share…" icon="share-social" tint={TINTS.blue} onPress={share} chevron />}
      </Card>

      <Heading>Restore</Heading>
      <Card icons>
        {drive && <Row title="Restore from Google Drive…" subtitle="Pick one of your backups" icon="logo-google" tint={TINTS.green} onPress={fromDrive} chevron />}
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
