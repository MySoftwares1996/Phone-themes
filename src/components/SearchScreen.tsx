import { Arrival, Arrives } from '../controlcenter/Arrives';
import { Leaving } from '../design/Comes';
import { Frost } from '../design/Frost';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { use, memo, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, Keyboard, KeyboardAvoidingView, Linking, ScrollView, StyleSheet, ToastAndroid, View } from 'react-native';
import { Clear } from '../design/SafeArea';

import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import type { InstalledApp } from '../../modules/launcher-kit';
import { space, touch, type } from '../design/tokens';
import { Text, TextInput } from '../design/systemFont';
import { usePowerSave } from '../hooks/powerSave';
import { byUse, suggestedNow, suggestedTitle } from '../openedApps';
import { searchApps } from '../searchApps';
import { MOST_PEOPLE, searchPeople } from '../searchPeople';
import { showAppMenu } from '../appMenu';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { noted } from '../support/errorLog';
import { useResting } from '../rest';
import { IconImage, InstalledAppIcon, openApp, useAppIcon } from './InstalledAppIcon';
import { controlCenter } from '../controlcenter/native';
import { answer } from '../sums';
import type { SettingsPage } from './help/nav';
import { found as look } from './searchLook';
import { PeopleFound, useContacts } from './SearchPeople';
import { SettingsHits, settingsFor } from './SearchSettings';

type Props = {
  /** The home screen, seen blurred through it (Android). */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  apps: InstalledApp[];
  onClose: () => void;
  /** After an app or a web search was opened from here. */
  onOpened: () => void;
  /** One of this app's own settings was found and tapped. */
  onSettings: (page: SettingsPage) => void;
};

const SUGGESTED = 8;
const COLUMNS = 4;
/** One letter can fit nearly every app: these many are drawn, and one more letter finds the rest. */
const MOST = 32;

function TopHit({ app, onOpened }: { app: InstalledApp; onOpened: () => void }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const icon = useAppIcon(app.packageName, corner);
  const resting = useResting(app.packageName);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Top hit: ${app.label}${resting ? ', resting' : ''}`}
      onPress={() => {
        openApp(app.packageName, { onOpened });
      }}
      onLongPress={() => showAppMenu(app)}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <View style={resting && styles.resting}>{icon ? <IconImage uri={icon} size={44} corner={corner} /> : <View style={styles.blank} />}</View>
      <Text numberOfLines={1} style={[styles.name, styles.flex]}>
        {app.label}
      </Text>
    </Pressable>
  );
}

const Grid = memo(function Grid({ apps, onOpened }: { apps: InstalledApp[]; onOpened: () => void }) {
  return (
    <View style={styles.grid}>
      {apps.map((a) => (
        <View key={a.packageName} style={styles.cell}>
          <InstalledAppIcon app={a} width="100%" tileSize={52} onOpened={onOpened} />
        </View>
      ))}
    </View>
  );
});

/** Search as on an iPhone: suggestions first, results as you type, the box just above the keyboard. */
export function SearchScreen({ blurTarget, apps, onClose, onOpened, onSettings }: Props) {
  const saving = usePowerSave();
  const [query, setQuery] = useState('');
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const come = use(Arrival);
  const leaving = use(Leaving);
  // The keyboard goes with it, not after it.
  useEffect(() => {
    if (leaving) Keyboard.dismiss();
  }, [leaving]);
  // A moment after the screen is up, or Android may not bring the keyboard.
  useEffect(() => {
    const id = setTimeout(() => field.current?.focus(), 100);
    return () => {
      clearTimeout(id);
      Keyboard.dismiss();
    };
  }, []);

  const suggested = useMemo(() => {
    const byPackage = new Map(apps.map((a) => [a.packageName, a]));
    const opened = suggestedNow().flatMap((p) => byPackage.get(p) ?? []);
    return [...opened, ...apps.filter((a) => !opened.includes(a))].slice(0, SUGGESTED);
  }, [apps]);
  const ranked = useMemo(() => byUse(apps), [apps]);
  const q = query.trim();
  // The letters appear at once; the icons follow, and a letter typed meanwhile is not kept waiting for them.
  const wanted = useDeferredValue(q);
  const found = useMemo(() => searchApps(ranked, wanted), [ranked, wanted]);
  const others = useMemo(() => found.slice(1, MOST + 1), [found]);
  const sum = answer(q);
  const contacts = useContacts();
  const { people, called } = contacts;
  const persons = useMemo(() => searchPeople(people, wanted, called), [people, wanted, called]);
  const settings = useMemo(() => settingsFor(wanted, found.length + persons.length > 0), [wanted, found, persons]);
  const setting = settings.controls.length + settings.pages.length > 0;
  const copy = () => {
    if (sum === null) return;
    controlCenter?.copyText(String(sum));
    ToastAndroid.show('Copied', ToastAndroid.SHORT);
  };

  // The phone's own "speak now" box; what it heard goes into the search field.
  const listening = useRef(false);
  const speak = async () => {
    if (listening.current) return;
    listening.current = true;
    try {
      const heard = await IntentLauncher.startActivityAsync('android.speech.action.RECOGNIZE_SPEECH', {
        extra: { 'android.speech.extra.LANGUAGE_MODEL': 'free_form' },
      });
      const said = (heard.extra as Record<string, unknown> | undefined)?.['android.speech.extra.RESULTS'];
      const first: unknown = Array.isArray(said) ? said[0] : null;
      // "Open camera" means the camera.
      if (typeof first === 'string') setQuery(first.replace(/^open\s+/i, ''));
    } catch (e) {
      noted('Search')(e);
      ToastAndroid.show('Speech typing did not open', ToastAndroid.SHORT);
    } finally {
      listening.current = false;
    }
  };

  const searchWeb = () => {
    Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(q)}`).then(onOpened, noted('Search'));
  };
  // The Play Store app where the phone has it, else its web page.
  const searchStore = () => {
    const words = encodeURIComponent(q);
    Linking.openURL(`market://search?q=${words}&c=apps`)
      .catch(() => Linking.openURL(`https://play.google.com/store/search?q=${words}&c=apps`))
      .then(onOpened, noted('Search'));
  };
  const submit = () => {
    if (!q) return;
    // What is typed now, which the icons on screen may not have caught up with.
    const [top] = searchApps(ranked, q);
    if (top) openApp(top.packageName, { onOpened });
    // Nobody is called, and nothing switched, by the key alone.
    else if (persons.length || setting) Keyboard.dismiss();
    else searchWeb();
  };

  return (
    <Animated.View style={[styles.screen, come && { opacity: come.interpolate({ inputRange: [0, 0.55], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
      {/* The home screen through frosted glass. Hot or on Battery saver a plain sheet instead: work saved for the phone. */}
      <Frost blurTarget={blurTarget} blurMethod={saving ? 'none' : 'dimezisBlurViewSdk31Plus'} intensity={80} tint="dark" style={[StyleSheet.absoluteFill, saving ? styles.plain : styles.frost]} />
      <Clear style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <ScrollView {...SOFT_SCROLL} style={styles.flex} contentContainerStyle={styles.results} keyboardShouldPersistTaps="handled">
            {!q && suggested.length > 0 && (
              <Arrives order={2} up style={styles.card}>
                <Text style={styles.heading}>{suggestedTitle()}</Text>
                <Grid apps={suggested} onOpened={onOpened} />
              </Arrives>
            )}
            {!!q && found.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.heading}>Top hit</Text>
                <TopHit app={found[0]} onOpened={onOpened} />
              </View>
            )}
            {!!q && persons.length > 0 && <PeopleFound people={persons.slice(0, MOST_PEOPLE)} called={called} onOpened={onOpened} />}
            {!!q && setting && <SettingsHits {...settings} onOpened={onOpened} onPage={onSettings} />}
            {!!q && found.length > 1 && (
              <View style={styles.card}>
                <Text style={styles.heading}>Apps</Text>
                <Grid apps={others} onOpened={onOpened} />
                {found.length > MOST + 1 && <Text style={styles.heading}>{`${found.length - MOST - 1} more. Type another letter.`}</Text>}
              </View>
            )}
            {!!q && contacts.allowed === false && (
              <Pressable accessibilityRole="button" onPress={contacts.allow} style={({ pressed }) => [styles.card, styles.line, pressed && styles.pressed]}>
                <Ionicons name="person-add" size={20} color="#FFFFFF" />
                <Text numberOfLines={1} style={[styles.name, styles.flex]}>Find people too</Text>
              </Pressable>
            )}
            {sum !== null && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Answer ${sum}. Tap to copy`} onPress={copy} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
                <Text style={styles.heading}>Answer · tap to copy</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.sum}>{sum.toLocaleString('en-IN', { maximumFractionDigits: 8 })}</Text>
              </Pressable>
            )}
            {!!q && q === wanted && found.length === 0 && sum === null && (
              <Pressable accessibilityRole="button" onPress={searchStore} style={({ pressed }) => [styles.card, styles.line, pressed && styles.pressed]}>
                <Ionicons name="logo-google-playstore" size={20} color="#FFFFFF" />
                <Text numberOfLines={1} style={[styles.name, styles.flex]}>
                  Get “{q}” from the Play Store
                </Text>
              </Pressable>
            )}
            {!!q && (
              <Pressable accessibilityRole="button" onPress={searchWeb} style={({ pressed }) => [styles.card, styles.line, pressed && styles.pressed]}>
                <Ionicons name="globe-outline" size={20} color="#FFFFFF" />
                <Text numberOfLines={1} style={[styles.name, styles.flex]}>
                  Search the web for “{q}”
                </Text>
              </Pressable>
            )}
          </ScrollView>
          <Arrives order={0} up style={styles.bottom}>
            <View style={styles.box}>
              <Ionicons name="search" size={17} color="rgba(255,255,255,0.8)" />
              <TextInput
                ref={field}
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={submit}
                returnKeyType="search"
                autoCorrect={false}
                accessibilityLabel="Search field"
                placeholder="Search"
                placeholderTextColor="rgba(255,255,255,0.6)"
                style={styles.input}
              />
              <Pressable accessibilityRole="button" accessibilityLabel="Speak to search" hitSlop={12} onPress={speak}>
                <Ionicons name="mic-outline" size={20} color="rgba(255,255,255,0.85)" />
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
              <Text style={styles.name}>Cancel</Text>
            </Pressable>
          </Arrives>
        </KeyboardAvoidingView>
      </Clear>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sum: { color: '#FFFFFF', fontSize: 34, fontWeight: '700' },
  screen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  frost: { backgroundColor: 'rgba(34,20,28,0.36)' },
  plain: { backgroundColor: 'rgba(20,22,36,0.98)' },
  flex: { flex: 1 },
  results: { padding: space.lg, gap: space.md },
  card: look.card,
  heading: look.heading,
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  cell: { width: `${100 / COLUMNS}%` },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.min },
  resting: { opacity: 0.4 },
  blank: { width: 44, height: 44 },
  name: { ...type.body, color: '#FFFFFF' },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm },
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touch.min,
    paddingHorizontal: space.lg,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.31)',
  },
  input: { flex: 1, ...type.body, color: '#FFFFFF', paddingVertical: space.sm },
  cancel: { minHeight: touch.min, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
