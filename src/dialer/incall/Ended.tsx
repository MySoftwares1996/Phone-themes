import {useEffect, useRef, useState} from 'react';
import {Animated, Easing, ScrollView, View} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text, TextInput} from '../../design/systemFont';
import {closeCallScreen} from '../calls';
import {EndedCall, Native, quiet} from '../native';
import {DARK} from '../theme';
import {toast} from '../toast';
import {formatDuration} from '../logic/format';
import {formatNumber, isBlankNumber} from '../logic/dial';
import {initialsOf} from '../logic/contactForm';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {RoundBtn} from '../components/ui';
import {CRYSTAL} from '../../design/crystal';
import {useContactUI} from '../contacts/ContactUI';
import {ON, INK, DIM} from './shared';

// ——— Ended ———

export function Ended({e, recorded, onCallBack, onClose}: {e: EndedCall; recorded: boolean; onCallBack: () => void; onClose: () => void}) {
  const contactUI = useContactUI();
  const [left, setLeft] = useState(6);
  const [held, setHeld] = useState(false);
  const [locked, setLocked] = useState(true);
  const [file, setFile] = useState<string | null>(null);
  const has = !isBlankNumber(e.number);
  const title = e.name ?? (has ? formatNumber(e.number) : 'Private Number');

  const closed = useRef(false);
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    onClose();
    Native.clearEnded().catch(quiet);
    closeCallScreen();
  };
  useEffect(() => {
    Native.isLocked().then(setLocked).catch(() => setLocked(true));
    if (recorded) {
      Native.recordings()
        .then(list => setFile(list.length ? list.reduce((a, b) => (b.modified > a.modified ? b : a)).name : null))
        .catch(quiet);
    }
  }, [recorded]);
  // Counts down and closes itself unless you touch the screen.
  useEffect(() => {
    if (held) return;
    if (left <= 0) {
      close();
      return;
    }
    const id = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(id);
  }, [left, held]);
  const hold = () => setHeld(true);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, {toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true}).start();
  }, [fade]);

  const buttons: {icon: IconName; label: string; tone: 'green' | 'dark'; onPress: () => void}[] = [];
  if (has) {
    buttons.push({icon: 'phoneFill', label: 'Call Back', tone: 'green', onPress: () => { onCallBack(); Native.clearEnded().catch(quiet); Native.placeCall(e.number, e.simId).catch(quiet); }});
    buttons.push({icon: 'messageFill', label: 'Message', tone: 'dark', onPress: () => Native.sendSms(e.number).catch(quiet)});
    if (!e.name && !locked) buttons.push({icon: 'userPlus', label: 'Add', tone: 'dark', onPress: () => contactUI.offerAdd(e.number)});
    if (!e.name && !locked) {
      buttons.push({
        icon: 'block', label: 'Report Spam', tone: 'dark',
        onPress: async () => toast((await Native.block(e.number).catch(() => false)) ? 'Reported and blocked' : "Couldn't block. Make Dialer your phone app first."),
      });
    }
  }
  buttons.push({icon: 'close', label: 'Close', tone: 'dark', onPress: close});

  const [note, setNote] = useState('');
  const endedAt = useRef(Date.now()).current;
  const noted = useRef(false);
  const saveNote = () => {
    const words = note.trim();
    // Emptied after it was saved: the old words go too.
    if (words || noted.current) Native.setString(`note:${has ? e.number : 'private'}:${endedAt}`, words.slice(0, 500)).catch(quiet);
    noted.current = !!words;
  };
  // Closing, Call Back or a new call can take the page away while the keyboard is still up.
  const newest = useRef(saveNote);
  useEffect(() => {
    newest.current = saveNote;
  });
  useEffect(() => () => newest.current(), []);
  const stat = (value: string, label: string) => (
    <View style={[CRYSTAL, {flex: 1, alignItems: 'center', borderRadius: 16, paddingVertical: 12, marginHorizontal: 4}]}>
      <Text style={{color: INK, fontSize: 18, fontWeight: '800'}}>{value}</Text>
      <Text style={{color: DIM, fontSize: 13, marginTop: 2}}>{label}</Text>
    </View>
  );

  return (
    <Animated.View style={{flex: 1, opacity: fade}} onTouchStart={hold}>
      <ScrollView {...SOFT_SCROLL} contentContainerStyle={{flexGrow: 1, justifyContent: 'center', padding: 20}} keyboardShouldPersistTaps="handled">
        <View style={[CRYSTAL, {borderRadius: 30, padding: 18}]}>
          <View style={{alignItems: 'center'}}>
            <View style={[CRYSTAL, {borderRadius: 32, width: 64, height: 64, alignItems: 'center', justifyContent: 'center'}]}>
              {e.name ? <Text style={{color: INK, fontSize: 26, fontWeight: '700'}}>{initialsOf(e.name)}</Text> : <Icon name="person" size={30} color={INK} />}
            </View>
            <Text style={{color: DIM, fontSize: 14, marginTop: 10}}>Call ended</Text>
            <Text style={{color: INK, fontSize: 28, fontWeight: '800', letterSpacing: -0.6, marginTop: 2, textAlign: 'center'}} numberOfLines={2}>{title}</Text>
          </View>
          <View style={{flexDirection: 'row', marginTop: 16, marginHorizontal: -4}}>
            {stat(e.durationSec > 0 ? formatDuration(e.durationSec) : '0s', 'Duration')}
            {stat(new Date(endedAt).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), 'Ended')}
          </View>

          {recorded ? (
            <View style={[CRYSTAL, {flexDirection: 'row', alignItems: 'center', borderRadius: 18, padding: 10, marginTop: 12}]}>
              <View style={{width: 38, height: 38, borderRadius: 19, backgroundColor: DARK.red, alignItems: 'center', justifyContent: 'center'}}>
                <Icon name="record" size={18} color={ON} />
              </View>
              <View style={{flex: 1, marginLeft: 12}}>
                <Text style={{color: INK, fontSize: 15.5, fontWeight: '700'}}>Recording saved</Text>
                <Text style={{color: DIM, fontSize: 13}}>Settings › Recordings</Text>
              </View>
              {file && !locked ? (
                <Tap onPress={() => { hold(); Native.openRecording(file, false).catch(quiet); }} accessibilityRole="button" accessibilityLabel="Play recording" style={{width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center'}}>
                  <Icon name="play" size={17} color={INK} />
                </Tap>
              ) : null}
            </View>
          ) : null}

          <View style={[CRYSTAL, {flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingHorizontal: 12, marginTop: 12}]}>
            <Icon name="note" size={18} color={DIM} />
            <TextInput
              value={note}
              onChangeText={setNote}
              onFocus={hold}
              onBlur={saveNote}
              onSubmitEditing={saveNote}
              placeholder="Add a note about this call…"
              placeholderTextColor={DIM}
              maxLength={500}
              returnKeyType="done"
              style={{flex: 1, color: INK, fontSize: 15, paddingVertical: 12, paddingHorizontal: 10}}
            />
          </View>

        <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 34, columnGap: 14, rowGap: 22}}>
          {buttons.map(b => (
            <RoundBtn key={b.label} icon={b.icon} label={b.label} tone={b.tone === 'dark' ? 'crystal' : b.tone} glow={b.tone === 'green'} size={58} captionColor={INK} onPress={() => { hold(); b.onPress(); }} />
          ))}
        </View>
        </View>
        {!held ? <Text style={{color: DIM, fontSize: 13, textAlign: 'center', marginTop: 26}}>{`Closing in ${left}s · tap to keep open`}</Text> : null}
      </ScrollView>
    </Animated.View>
  );
}

