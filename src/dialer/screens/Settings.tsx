import {useCallback, useEffect, useMemo, useState} from 'react';
import {ScrollView, View} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {ActionSheet, Cell, Confirm, Glass, Group, Segmented, Switch} from '../components/ui';
import {AppIcon} from '../components/AppIcon';
import {Icon} from '../components/Icon';
import {Tap} from '../components/Tap';
import {useFoot, useTopRoom} from '../components/insets';
import {Native, Sim, VersionInfo, quiet} from '../native';
import {loadPrefs, setPref, usePrefs} from '../prefs';
import {useTheme} from '../theme';
import {toast} from '../toast';
import {toCsv} from '../logic/csv';
import {buildBackup, parseBackup} from '../logic/backup';
import {useData} from '../data';
import {RecordingsCard} from './RecordingsCard';
import {BlockedScreen} from './Blocked';
import {CleanerScreen} from './Cleaner';
import {SpeedDial} from './Favourites';
import {focusSummary, manualOn, nextOccurrence, stepTime, timeLabel} from '../logic/focus';

export type SettingsPage = 'calls' | 'voice' | 'recordings' | 'blocked' | 'cleaner' | 'display' | 'about';
export const PAGE_TITLES: Record<SettingsPage, string> = {
  calls: 'Calls',
  voice: 'Voice clarity',
  recordings: 'Recordings',
  blocked: 'Blocked numbers',
  cleaner: 'Clean up contacts',
  display: 'Display and sounds',
  about: 'Backup and help',
};

/** A settings row with an iOS switch. */
function Toggle({label, hint, value, onChange}: {label: string; hint?: string; value: boolean; onChange: (v: boolean) => void}) {
  return <Cell title={label} subtitle={hint} onPress={() => onChange(!value)} right={<Switch value={value} onValueChange={onChange} label={label} />} />;
}

/** Room over and under a page: what floats over it in the phone app. */
export function useEnds() {
  const top = useTopRoom();
  const foot = useFoot();
  return useMemo(() => ({paddingTop: 4 + top, paddingBottom: 40 + foot}), [top, foot]);
}

/** One page of the settings. Also in Settings of the home screen, under Dialer. `own`: in the phone app itself, where it can call. */
export function PageView({page, own}: {page: SettingsPage; own?: boolean}) {
  switch (page) {
    case 'calls':
      return <CallsPage own={own} />;
    case 'voice':
      return <VoicePage />;
    case 'recordings':
      return <RecordingsPage />;
    case 'blocked':
      return <BlockedScreen />;
    case 'cleaner':
      return <CleanerScreen />;
    case 'display':
      return <DisplayPage />;
    case 'about':
      return <AboutPage />;
  }
}

export function SettingsScreen({page, onPage}: {page: SettingsPage | null; onPage: (p: SettingsPage) => void}) {
  const ends = useEnds();
  const t = useTheme();
  const [ver, setVer] = useState<VersionInfo | null>(null);
  const [isDefault, setIsDefault] = useState(true);
  const [counts, setCounts] = useState<{rec: number; blocked: number; sim: string | null}>({rec: 0, blocked: 0, sim: null});

  const refresh = useCallback(async () => {
    await loadPrefs();
    setIsDefault(await Native.isDefaultDialer().catch(() => true));
  }, []);
  useEffect(() => {
    refresh();
    Native.version().then(setVer).catch(quiet);
    Promise.all([Native.recordings().catch(() => []), Native.blocked().catch(() => []), Native.sims().catch(() => [])]).then(([r, b, sims]) =>
      setCounts({rec: r.length, blocked: b.length, sim: sims.length > 1 ? `${sims.length} SIMs` : sims.length === 1 ? 'SIM 1' : null}),
    );
  }, [refresh]);

  if (page) return <PageView page={page} own />;

  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={ends}>
      <Glass radius={26} style={{marginHorizontal: 16, marginTop: 8, paddingHorizontal: 20, paddingVertical: 20, alignItems: 'center'}}>
        <View style={{borderRadius: 17, overflow: 'hidden'}}>
          <AppIcon size={64} />
        </View>
        <Text style={{color: t.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.3, marginTop: 10}}>Dialer</Text>
        <Text style={{color: isDefault ? t.sub : t.orange, fontSize: 15, marginTop: 1, textAlign: 'center'}}>{isDefault ? 'Your phone app' : 'Not your phone app yet'}{ver ? ` · Version ${ver.name}` : ''}</Text>
      </Glass>
      {!isDefault ? (
        <Group footer="Needed to answer calls, record them and block numbers.">
          <Cell icon="phoneFill" color={t.green} title="Make Dialer your phone app" titleColor={t.primary} onPress={async () => { await Native.requestDefaultDialer().catch(() => false); refresh(); }} />
        </Group>
      ) : null}
      <Group>
        <Cell icon="phoneFill" color={t.green} title="Calls" value={counts.sim ?? undefined} chevron onPress={() => onPage('calls')} />
        <Cell icon="speakerFill" color={t.teal} title="Voice clarity" chevron onPress={() => onPage('voice')} />
        <Cell icon="recordRing" color={t.red} title="Recordings" value={counts.rec > 0 ? String(counts.rec) : undefined} chevron onPress={() => onPage('recordings')} />
        <Cell icon="block" color={t.indigo} title="Blocked numbers" value={counts.blocked > 0 ? String(counts.blocked) : undefined} chevron onPress={() => onPage('blocked')} />
        <Cell icon="people" color={t.primary} title="Clean up contacts" chevron onPress={() => onPage('cleaner')} />
      </Group>
      <Group>
        <Cell icon="sun" color={t.orange} title="Display and sounds" chevron onPress={() => onPage('display')} />
        <Cell icon="info" color={t.gray} title="Backup and help" chevron onPress={() => onPage('about')} />
      </Group>
    </ScrollView>
  );
}

function VoicePage() {
  const ends = useEnds();
  const t = useTheme();
  const {get, set} = usePrefs();
  const tip = (title: string, body: string) => (
    <View style={{paddingHorizontal: 20, paddingVertical: 13}}>
      <Text style={{color: t.text, fontSize: 17}}>{title}</Text>
      <Text style={{color: t.sub, fontSize: 14.5, lineHeight: 20, marginTop: 2}}>{body}</Text>
    </View>
  );
  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={ends}>
      <Group footer="Bluetooth carries calls as low-quality mono, which sounds thin and muffled. With this on, a call starts on the phone's earpiece even when a Bluetooth device is connected. You can still switch to Bluetooth from the call screen.">
        <Toggle label="Prefer phone over Bluetooth" value={get('prefer_earpiece')} onChange={v => set('prefer_earpiece', v)} />
      </Group>
      <Group header="Phone settings that improve voice" footer="Android and the network decide how the other person sounds. These open the phone's own settings.">
        <Cell icon="globe" color={t.green} title="Mobile network" subtitle="VoLTE and Wi-Fi Calling" chevron onPress={() => Native.openSystemScreen('mobile')} />
        <Cell icon="speakerFill" color={t.orange} title="Sound" subtitle="Call noise reduction" chevron onPress={() => Native.openSystemScreen('sound')} />
        <Cell icon="bluetooth" color={t.primary} title="Bluetooth devices" chevron onPress={() => Native.openSystemScreen('bluetooth')} />
      </Group>
      <Group header="Tips">
        {tip('Turn on HD voice and VoLTE', 'In Mobile Network, enable VoLTE / HD Voice (and Wi-Fi Calling at home). Calls on 3G or weak signal sound robotic.')}
        {tip('Use the earpiece in quiet places', 'Speaker mode picks up echo. Tap Speaker or Audio on the call screen to see which output is active.')}
        {tip('Check the log after a bad call', 'Settings › Backup and help › Diagnostics shows which audio output each call used.')}
      </Group>
    </ScrollView>
  );
}

/** A "−  time  +" row: 30-minute steps, wraps around midnight. */
function TimeRow({title, minutes, onChange}: {title: string; minutes: number; onChange: (m: number) => void}) {
  const t = useTheme();
  const step = (label: string, by: number) => (
    <Tap onPress={() => onChange(stepTime(minutes, by))} accessibilityRole="button" accessibilityLabel={`${title} ${by > 0 ? 'later' : 'earlier'}`} hitSlop={6} scaleTo={0.9}
      style={{width: 36, height: 36, borderRadius: 18, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center'}}>
      <Text style={{color: t.text, fontSize: 20, fontWeight: '500', marginTop: -1}}>{label}</Text>
    </Tap>
  );
  return (
    <Cell
      title={title}
      right={
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
          {step('−', -30)}
          <Text style={{color: t.text, fontSize: 17, minWidth: 78, textAlign: 'center', fontVariant: ['tabular-nums']}}>{timeLabel(minutes)}</Text>
          {step('+', 30)}
        </View>
      }
    />
  );
}

/** Focus mode: only favourites ring; everyone else rings silently and shows up as a missed call. */
function FocusGroup() {
  const {get, set} = usePrefs();
  const [choose, setChoose] = useState(false);
  const nowMs = Date.now();
  const settings = {now: get('focus_now'), until: Number(get('focus_until')) || 0, scheduled: get('focus_sched'), from: get('focus_from'), to: get('focus_to')};
  const on = manualOn(settings, nowMs);
  const start = (untilMs: number) => {
    set('focus_until', String(untilMs));
    set('focus_now', true);
    setChoose(false);
  };
  return (
    <>
      <Group header="Quiet time" footer={`${focusSummary(settings, nowMs)} Others ring silently and still appear in Recents.`}>
        <Toggle
          label="Quiet now"
          hint="Only favourites ring"
          value={on}
          onChange={v => {
            if (v) setChoose(true);
            else {
              set('focus_now', false);
              set('focus_until', '0');
            }
          }}
        />
        <Toggle label="Every day" value={get('focus_sched')} onChange={v => set('focus_sched', v)} />
        {get('focus_sched') ? <TimeRow title="From" minutes={get('focus_from')} onChange={m => set('focus_from', m)} /> : null}
        {get('focus_sched') ? <TimeRow title="Until" minutes={get('focus_to')} onChange={m => set('focus_to', m)} /> : null}
        <Toggle label="Let urgent callers through" hint="A second call within 3 minutes rings" value={get('focus_repeat')} onChange={v => set('focus_repeat', v)} />
      </Group>
      <Group header="Who can ring then">
        <View style={{padding: 12}}>
          <Segmented options={['Favourites only', 'All contacts']} selected={get('focus_allow') as number} onSelect={i => set('focus_allow', i)} />
        </View>
      </Group>
      <ActionSheet
        visible={choose}
        onClose={() => setChoose(false)}
        title="Turn on quiet time"
        message="Only favourites will ring. Others ring silently."
        actions={[
          {label: 'For 1 hour', icon: 'clock', onPress: () => start(Date.now() + 3600_000)},
          {label: `Until ${timeLabel(get('focus_to'))}`, icon: 'clock', onPress: () => start(nextOccurrence(get('focus_to'), Date.now()))},
          {label: 'Until I turn it off', icon: 'clock', onPress: () => start(0)},
        ]}
      />
    </>
  );
}

function CallsPage({own}: {own?: boolean}) {
  const ends = useEnds();
  const t = useTheme();
  const {get, set} = usePrefs();
  const [sims, setSims] = useState<Sim[]>([]);
  useEffect(() => {
    Native.sims().then(setSims).catch(quiet);
  }, []);
  const current = get('default_sim') as string | null;
  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={ends}>
      <Group header="Calls page" footer="Unified shows favourites and recents on one page. Classic gives each a page of its own.">
        <View style={{padding: 12}}>
          <Segmented options={['Unified', 'Classic']} selected={get('calls_view') as number} onSelect={i => set('calls_view', i)} />
        </View>
        <Toggle label="Tap a call to call back" hint="Off: a tap opens that person's page" value={get('row_calls')} onChange={v => set('row_calls', v)} />
      </Group>
      {sims.length > 1 ? (
        <Group header="Default SIM for calls">
          <Cell title="Ask every time" onPress={() => set('default_sim', null)} right={!current ? <Icon name="check" size={20} color={t.primary} strokeWidth={2.6} /> : undefined} />
          {sims.map((sim, i) => (
            <Cell key={sim.id} title={`SIM ${i + 1} · ${sim.label}`} onPress={() => set('default_sim', sim.id)} right={current === sim.id ? <Icon name="check" size={20} color={t.primary} strokeWidth={2.6} /> : undefined} />
          ))}
        </Group>
      ) : null}
      {own ? <SpeedDial /> : null}
      <Group header="Spam" footer="Telemarketer (140-series) and listed spam numbers are rejected before they ring and stay in Recents. Saved contacts are never blocked. Block more from a call's menu in Recents.">
        <Toggle label="Block promotional calls" value={get('block_spam')} onChange={v => set('block_spam', v)} />
        <Toggle label="Community spam list" hint="Downloads a list of reported numbers about once a day. Your numbers are never sent anywhere." value={get('community_spam')} onChange={v => set('community_spam', v)} />
        <Toggle label="Silence unknown callers" hint="Numbers that are not in your contacts ring silently." value={get('silence_unknown')} onChange={v => set('silence_unknown', v)} />
      </Group>
      <FocusGroup />
      <Group header="Incoming call screen" footer="Slide to answer needs a deliberate swipe, so a pocket touch can't answer. Buttons answer or decline with one tap.">
        <View style={{padding: 12}}>
          <Segmented options={['Slide to answer', 'Buttons']} selected={get('call_style') as number} onSelect={i => set('call_style', i)} />
        </View>
      </Group>
      <Group header="When ringing">
        <Toggle label="Flash LED" value={get('flash_ring')} onChange={v => set('flash_ring', v)} />
        <Toggle label="Flip to silence" hint="Turn the phone face-down to silence a ringing call." value={get('flip_silence')} onChange={v => set('flip_silence', v)} />
        <Toggle label="Announce callers" hint="Reads the caller's name aloud." value={get('speak_caller')} onChange={v => set('speak_caller', v)} />
        <Cell title="Ringtone and vibration" chevron onPress={() => Native.openSoundSettings()} />
      </Group>
      <Group header="Missed calls" footer="Missed-call notifications get an In 15 min button. The summary arrives about 9 am and lists people you haven't called back.">
        <Toggle label="Morning summary" hint="Who you missed and haven't called back" value={get('missed_digest')} onChange={v => set('missed_digest', v)} />
        <Toggle label="Hide callers on lock screen" hint="Shows only Missed call until you unlock" value={get('hide_lock')} onChange={v => set('hide_lock', v)} />
      </Group>
      <Group header="During calls">
        <Toggle label="Keep screen on" value={get('keep_screen')} onChange={v => set('keep_screen', v)} />
      </Group>
    </ScrollView>
  );
}

function RecordingsPage() {
  const ends = useEnds();
  const {get, set} = usePrefs();
  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={ends}>
      <Group footer="Otherwise the reminder that the call is being recorded shows only the first time.">
        <Toggle label="Ask before recording" value={get('ask_record')} onChange={v => set('ask_record', v)} />
      </Group>
      <RecordingsCard />
    </ScrollView>
  );
}

function DisplayPage() {
  const ends = useEnds();
  const {get, set} = usePrefs();
  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={ends}>
      <Group header="Appearance">
        <View style={{padding: 12}}>
          <Segmented options={['Automatic', 'Dark', 'Light']} selected={get('theme_mode') as number} onSelect={i => set('theme_mode', i)} />
        </View>
      </Group>
      <Group header="Keypad">
        <Toggle label="Dial tones" value={get('dial_tones')} onChange={v => set('dial_tones', v)} />
        <Toggle label="Vibrate on key press" value={get('dial_vibrate')} onChange={v => set('dial_vibrate', v)} />
      </Group>
      <Group header="Privacy" footer="Asks for your fingerprint, face or screen lock to open the app, and again after it has been away for 30 seconds. Incoming calls are never blocked.">
        <Toggle
          label="Lock Dialer"
          value={get('app_lock')}
          onChange={async v => {
            const r = await Native.authenticate(v ? 'Turn on Dialer lock' : 'Turn off Dialer lock').catch(() => 'failed' as const);
            if (r === 'unavailable') toast("Set a screen lock or fingerprint in your phone's settings first.");
            else if (r === 'ok') set('app_lock', v);
          }}
        />
      </Group>
      <Group header="Call screen">
        <Toggle label="Larger buttons" value={get('big_buttons')} onChange={v => set('big_buttons', v)} />
      </Group>
    </ScrollView>
  );
}

/** Circular progress for the download. */
function AboutPage() {
  const ends = useEnds();
  const t = useTheme();
  const [ver, setVer] = useState<VersionInfo | null>(null);
  const {recents, index} = useData();
  const [crash, setCrash] = useState<string | null>(null);
  const [activity, setActivity] = useState<string | null>(null);
  const [licences, setLicences] = useState(false);
  useEffect(() => {
    Native.version().then(setVer).catch(quiet);
    Native.lastCrash().then(setCrash).catch(quiet);
    Native.activityLog().then(setActivity).catch(quiet);
  }, []);
  const exportCsv = async () => {
    if (recents.length === 0) return toast('No calls to export');
    await Native.shareCsv(toCsv(recents, c => c.name ?? index.find(c.number)?.name ?? null)).catch(quiet);
  };
  const backUp = async () => {
    const text = buildBackup(await Native.prefs());
    // The date here: toISOString gives London's, which in India is yesterday until 5:30 in the morning.
    const now = new Date();
    const two = (n: number) => String(n).padStart(2, '0');
    const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
    if (await Native.saveBackupFile(`dialer-backup-${day}.json`, text).catch(() => false)) toast('Backup saved');
  };
  const apply = (text: string | null) => {
    const found = parseBackup(text ?? '');
    if (!found) return toast("That isn't a Dialer backup.");
    for (const [k, v] of Object.entries(found)) setPref(k, v);
    toast(`Restored ${Object.keys(found).length} settings`);
  };
  const restore = async () => {
    const text = await Native.openBackupFile().catch(() => null);
    if (text != null) apply(text);
  };
  const copyBackup = async () => {
    await Native.copyText(buildBackup(await Native.prefs()));
    toast('Backup copied. Paste it into a note or chat to keep it.');
  };
  const pasteBackup = async () => apply((await Native.readClipboard().catch(() => null)) ?? '');
  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={ends}>
      <View style={{alignItems: 'center', paddingTop: 14, paddingBottom: 8}}>
        <View style={{borderRadius: 24, overflow: 'hidden'}}>
          <AppIcon size={86} />
        </View>
        <Text style={{color: t.text, fontSize: 24, fontWeight: '700', marginTop: 12}}>Dialer</Text>
        <Text style={{color: t.sub, fontSize: 15, marginTop: 1}}>{ver ? `Version ${ver.name} · Android API ${ver.sdk}` : ' '}</Text>
      </View>
      <Group>
        <Cell icon="share" color={t.green} title="Export call history" subtitle="Share a spreadsheet (CSV) of your recent calls" onPress={exportCsv} />
        <Cell icon="note" color={t.orange} title="Back up settings" subtitle="Save your settings and call notes to a file" onPress={backUp} />
        <Cell icon="download" color={t.orange} title="Restore settings" subtitle="From a backup file" onPress={restore} />
        <Cell icon="note" color={t.gray} title="Copy backup as text" subtitle="Paste it into a note or chat instead" onPress={copyBackup} />
        <Cell icon="download" color={t.gray} title="Restore from copied text" onPress={pasteBackup} />
        <Cell icon="note" color={t.gray} title="Open-Source licences" chevron onPress={() => setLicences(true)} />
        <Cell icon="shield" color={t.indigo} title="Permissions and battery" chevron onPress={() => Native.openAppSettings()} />
      </Group>
      <Group header="Crash report" footer={crash ? undefined : 'No crashes recorded.'}>
        {crash ? <Text style={{color: t.sub, fontSize: 12.5, paddingHorizontal: 20, paddingVertical: 14, fontFamily: 'monospace'}} numberOfLines={6}>{crash}</Text> : null}
        {crash ? <Cell title="Share report" titleColor={t.primary} onPress={() => Native.shareCrash()} /> : null}
        {crash ? <Cell title="Clear" destructive onPress={async () => { await Native.clearCrash().catch(quiet); setCrash(null); }} /> : null}
      </Group>
      <Group header="Diagnostics" footer="Stays on this phone. Share it only if you want help with a problem. Nothing is uploaded.">
        <Text style={{color: t.sub, fontSize: 12.5, paddingHorizontal: 20, paddingVertical: 14, fontFamily: 'monospace'}} numberOfLines={8}>{activity ? activity.split('\n').slice(-8).join('\n') : 'Nothing recorded yet.'}</Text>
        <Cell title="Share activity log" titleColor={t.primary} onPress={() => Native.shareActivityLog().then(ok => !ok && toast('Nothing to share yet'))} />
        <Cell title="Clear" destructive onPress={async () => { await Native.clearActivityLog().catch(quiet); setActivity(null); }} />
      </Group>
      <Confirm visible={licences} title="Open-Source licences" cancel="Close" onCancel={() => setLicences(false)}>
        <Text style={{color: t.text, fontSize: 15, lineHeight: 21}}>
          {'React Native, React, Hermes · Expo · react-native-svg (MIT)\nAndroidX · Kotlin coroutines (Apache 2.0)'}
        </Text>
      </Confirm>
    </ScrollView>
  );
}
