import {useEffect, useRef, useState} from 'react';
import {Animated, Easing, ScrollView, View, useWindowDimensions} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text, TextInput} from '../../design/systemFont';
import {closeCallScreen} from '../calls';
import {usePerson} from '../data';
import {EndedCall, Native, quiet} from '../native';
import {CALL} from '../theme';
import {toast} from '../toast';
import {formatDuration} from '../logic/format';
import {formatNumber, isBlankNumber} from '../logic/dial';
import {nameAndPlace} from '../logic/contactForm';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {Avatar, Glass, RoundBtn} from '../components/ui';
import {useContactUI} from '../contacts/ContactUI';
import {ON, INK, DIM, lineText, titleOf, useCallSizes} from './shared';

// ——— Ended ———

export function Ended({e, recorded, onCallBack, onClose}: {e: EndedCall; recorded: boolean; onCallBack: () => void; onClose: () => void}) {
  const contactUI = useContactUI();
  const sizes = useCallSizes();
  const {width} = useWindowDimensions();
  const [left, setLeft] = useState(6);
  const [held, setHeld] = useState(false);
  const [locked, setLocked] = useState(true);
  const [file, setFile] = useState<string | null>(null);
  const has = !isBlankNumber(e.number);
  const who = usePerson(has ? e.number : null);
  const [name, place] = nameAndPlace(titleOf(e));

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

  const buttons: {icon: IconName; label: string; tone?: 'green'; onPress: () => void}[] = [];
  if (has) {
    buttons.push({icon: 'phoneFill', label: 'Call Back', tone: 'green', onPress: () => { onCallBack(); Native.clearEnded().catch(quiet); Native.placeCall(e.number, e.simId).catch(quiet); }});
    buttons.push({icon: 'messageFill', label: 'Message', onPress: () => Native.sendSms(e.number).catch(quiet)});
    if (!e.name && !locked) buttons.push({icon: 'userPlus', label: 'Add', onPress: () => contactUI.offerAdd(e.number)});
    if (!e.name && !locked) {
      buttons.push({
        icon: 'block', label: 'Report Spam',
        onPress: async () => toast((await Native.block(e.number).catch(() => false)) ? 'Reported and blocked' : "Couldn't block. Make Dialer your phone app first."),
      });
    }
  }
  buttons.push({icon: 'close', label: 'Close', onPress: close});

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
  const time = new Date(endedAt).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  const more = [place, e.name && has ? formatNumber(e.number) : ''].filter(Boolean).join(' · ');
  // Three in a row: five of them stand in two rows, three and two.
  const each = Math.min(sizes.place, Math.floor((width - 32) / 3));
  const stat = (value: string, label: string) => (
    <View style={{flex: 1, alignItems: 'center'}}>
      <Text style={{color: INK, fontSize: 20, fontWeight: '600'}}>{value}</Text>
      <Text style={{color: DIM, fontSize: 14, marginTop: 1}}>{label}</Text>
    </View>
  );

  return (
    <Animated.View style={{flex: 1, opacity: fade}} onTouchStart={hold}>
      <ScrollView {...SOFT_SCROLL} contentContainerStyle={{flexGrow: 1, paddingTop: sizes.low ? 8 : 24, paddingHorizontal: 16, paddingBottom: 12}} keyboardShouldPersistTaps="handled">
        <View style={{alignItems: 'center', paddingHorizontal: 8}}>
          <Text style={lineText}>Call ended</Text>
          <Text style={{color: INK, fontSize: 34, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center', marginTop: 1}} numberOfLines={2} accessibilityRole="header">{name}</Text>
          {more ? <Text style={{color: DIM, fontSize: 16, marginTop: 2}} numberOfLines={1}>{more}</Text> : null}
        </View>
        <View style={{flexGrow: 1, minHeight: 124, paddingVertical: 14, alignItems: 'center', justifyContent: 'center'}}>
          <Avatar name={e.name} uri={who?.photoUri} contactId={who?.contactId} size={sizes.low ? 92 : 132} />
        </View>

        <Glass blur radius={26} style={{paddingVertical: 14}}>
          <View style={{flexDirection: 'row'}}>
            {stat(e.durationSec > 0 ? formatDuration(e.durationSec) : '0s', 'Duration')}
            {stat(time, 'Ended')}
          </View>
        </Glass>

        {recorded ? (
          <Glass blur radius={26} style={{flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingLeft: 18, paddingRight: 12, marginTop: 10}}>
            <Icon name="recordRing" size={26} color={CALL.red} />
            <View style={{flex: 1, marginLeft: 14}}>
              <Text style={{color: INK, fontSize: 17}}>Recording saved</Text>
              <Text style={{color: DIM, fontSize: 14}}>Settings › Recordings</Text>
            </View>
            {file && !locked ? (
              <Tap onPress={() => { hold(); Native.openRecording(file, false).catch(quiet); }} accessibilityRole="button" accessibilityLabel="Play recording" style={{width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center'}}>
                <Icon name="play" size={18} color={INK} />
              </Tap>
            ) : null}
          </Glass>
        ) : null}

        <Glass blur radius={26} style={{flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 18, marginTop: 10}}>
          <Icon name="note" size={20} color={DIM} />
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
            style={{flex: 1, color: INK, fontSize: 17, paddingVertical: 12, paddingHorizontal: 12}}
          />
        </Glass>

        <View style={{flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignSelf: 'center', width: 3 * each, marginTop: 24, rowGap: 18}}>
          {buttons.map(b => (
            <View key={b.label} style={{width: each, alignItems: 'center'}}>
              <RoundBtn icon={b.icon} label={b.label} tone={b.tone ?? 'glass'} size={Math.min(68, sizes.circle)} iconColor={ON} captionColor={INK} captionSize={14} onPress={() => { hold(); b.onPress(); }} />
            </View>
          ))}
        </View>
        <Text style={{color: DIM, fontSize: 14, textAlign: 'center', marginTop: 16, opacity: held ? 0 : 1}}>{`Closing in ${left}s · tap to keep open`}</Text>
      </ScrollView>
    </Animated.View>
  );
}
