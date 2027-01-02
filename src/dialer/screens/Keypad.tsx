import {memo, useEffect, useMemo, useRef, useState} from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { feel } from '../../design/feel';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text, TextInput} from '../../design/systemFont';
import {Avatar, Confirm, IconBtn, TopBar} from '../components/ui';
import {useTopRoom} from '../components/insets';
import {Icon} from '../components/Icon';
import {Tap} from '../components/Tap';
import {useBarSpace} from '../components/GlassBar';
import {useContactUI} from '../contacts/ContactUI';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Native} from '../native';
import {getPref} from '../prefs';
import {Palette, useTheme} from '../theme';
import {ContactEntry} from '../logic/contacts';
import {cleanPasted, digitsOnly, formatNumber, isBlankNumber, nameToT9} from '../logic/dial';
import {CALL_OUTGOING} from '../logic/recents';
import {digitRange, splitAt, t9Range} from '../logic/highlight';
import {describeNumber} from '../logic/number';

const KEYS: [string, string][] = [
  ['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
  ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', ''],
];

/** One round key, darker while it is held. Memoised so typing draws only the number again, not all 12 keys. */
const Key = memo(function Key({t, d, letters, size, onPress, onLongPress}: {t: Palette; d: string; letters: string; size: number; onPress: (d: string) => void; onLongPress: (d: string) => void}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={d === '1' ? '1, hold for voicemail' : d === '0' ? '0, hold for plus' : d}
      onPress={() => onPress(d)}
      onLongPress={() => onLongPress(d)}
      delayLongPress={450}
      style={({pressed}) => ({width: size, height: size, borderRadius: size / 2, backgroundColor: pressed ? t.keyDown : t.key, alignItems: 'center', justifyContent: 'center'})}>
      <Text style={{color: t.text, fontSize: size * (d === '*' ? 0.56 : 0.46), lineHeight: size * (d === '*' ? 0.66 : 0.54), fontWeight: '400', marginTop: d === '*' ? size * 0.1 : letters || d === '1' ? -size * 0.03 : 0}}>{d}</Text>
      {letters ? <Text style={{color: t.text, fontSize: size * 0.145, lineHeight: size * 0.19, fontWeight: '600', letterSpacing: 1.6, marginTop: -size * 0.03, marginLeft: 1.6}}>{letters}</Text> : null}
      {d === '1' ? <View style={{height: size * 0.19, marginTop: -size * 0.03, justifyContent: 'center'}}><Icon name="voicemail" size={size * 0.2} color={t.text} /></View> : null}
    </Pressable>
  );
});

/** The part that was typed stands out, the rest is plain. */
export function Highlighted({text, range, style, strong}: {text: string; range: [number, number] | null; style: object; strong: string}) {
  const [a, b, c] = splitAt(text, range);
  return (
    <Text style={style} numberOfLines={1}>
      {a}
      <Text style={{color: strong}}>{b}</Text>
      {c}
    </Text>
  );
}

/** The keys, what they have typed, and who that could be. */
export function KeypadScreen({request, onSettings}: {request?: {number: string; seq: number}; onSettings?: () => void}) {
  const t = useTheme();
  const room = useTopRoom();
  const barSpace = useBarSpace();
  const {contacts, recents} = useData();
  const {call, voicemail} = useDial();
  const contactUI = useContactUI();
  const {width, height} = useWindowDimensions();
  const landscape = width > height;
  const [number, setNumber] = useState(request?.number ?? '');
  const [speedAsk, setSpeedAsk] = useState<string | null>(null);
  const numberRef = useRef(number);
  numberRef.current = number;

  // Every dial request (e.g. the same tel: link opened twice) refills the number.
  useEffect(() => {
    if (request) setNumber(request.number);
  }, [request]);

  // Keypad forms of every name and number, worked out once per address book instead of on every key press.
  const searchable = useMemo(() => contacts.map(c => ({c, t9: nameToT9(c.name), digits: digitsOnly(c.number).replace(/\D/g, '')})), [contacts]);
  const matchesList = useMemo(() => {
    const q = digitsOnly(number).replace(/\D/g, '');
    if (number.length < 2 || !q) return [];
    const seen = new Set<string>();
    const out: ContactEntry[] = [];
    for (const {c, t9, digits} of searchable) {
      if (!digits.includes(q) && !t9.includes(q)) continue;
      const key = `${c.contactId}:${digitsOnly(c.number).replace(/\D/g, '').slice(-10)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
      if (out.length >= 12) break;
    }
    return out;
  }, [number, searchable]);
  const info = useMemo(() => (digitsOnly(number).replace(/\D/g, '').length >= 3 ? describeNumber(number) : null), [number]);

  // Stable handlers (they read the latest number through the state setter) so keys don't re-render.
  const press = useMemo(
    () => (d: string) => {
      if (getPref('dial_tones')) Native.playTone(d).catch(() => {});
      if (getPref('dial_vibrate')) feel('tap');
      setNumber(n => (n.length >= 32 ? n : n + d));
    },
    [],
  );
  const longPress = useMemo(
    () => (d: string) => {
      if (d === '0') return setNumber(n => n + '+');
      if (numberRef.current.length > 0) return setNumber(n => n + d);
      if (d === '1') return voicemail();
      if (/[2-9]/.test(d)) {
        const s = getPref(`speed_${d}`) as string | null;
        if (s) call(s);
        else setSpeedAsk(d);
      }
    },
    [call, voicemail],
  );

  // Three keys and the room between them fill a phone's width; a short screen makes them smaller.
  const size = landscape ? Math.min(58, (height - 110) / 5) : Math.min(84, (width - 72) / 3.72, (height - room - barSpace - 168) / 5.8);
  const across = size * 0.3;
  const down = size * 0.2;
  const enough = digitsOnly(number).replace(/\D/g, '').length >= 3;
  const pad = (
    <View style={{alignSelf: 'center', rowGap: down}}>
      {[0, 1, 2, 3].map(r => (
        <View key={r} style={{flexDirection: 'row', columnGap: across}}>
          {KEYS.slice(r * 3, r * 3 + 3).map(([d, letters]) => (
            <Key key={d} t={t} d={d} letters={letters} size={size} onPress={press} onLongPress={longPress} />
          ))}
        </View>
      ))}
      <View style={{flexDirection: 'row', columnGap: across}}>
        <View style={{width: size}} />
        <Tap
          accessibilityRole="button"
          accessibilityLabel={number ? `Call ${formatNumber(number)}` : 'Call'}
          onPress={() => {
            if (number) call(number);
            else {
              // iOS: an empty call key brings back the last number you dialled.
              const last = recents.find(r => r.type === CALL_OUTGOING && !isBlankNumber(r.number));
              if (last) setNumber(cleanPasted(last.number));
            }
          }}
          scaleTo={0.92}>
          <View style={{width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.green}}>
            <Icon name="phoneFill" size={size * 0.44} color="#fff" />
          </View>
        </Tap>
        <View style={{width: size, alignItems: 'center', justifyContent: 'center'}}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete digit, hold to clear"
            onPress={() => setNumber(n => n.slice(0, -1))}
            onLongPress={() => setNumber('')}
            disabled={!number}
            hitSlop={10}
            style={({pressed}) => ({width: 56, height: 56, alignItems: 'center', justifyContent: 'center', opacity: number ? (pressed ? 0.5 : 1) : 0})}>
            <Icon name="backspace" size={30} color={t.sub} />
          </Pressable>
        </View>
      </View>
    </View>
  );

  const display = (
    <View style={{flex: 1, justifyContent: 'flex-end', paddingTop: room}}>
      <TextInput
        value={number}
        onChangeText={v => setNumber(cleanPasted(v))}
        showSoftInputOnFocus={false}
        contextMenuHidden={false}
        accessibilityLabel="Phone number"
        placeholder=""
        style={{color: t.text, fontSize: number.length > 15 ? 26 : number.length > 11 ? 32 : 38, fontWeight: '400', textAlign: 'center', paddingVertical: 0, paddingHorizontal: 24, letterSpacing: -0.2}}
      />
      {/* Who it could be, or where it is from: always as tall, so that the number stands still. */}
      <View style={{height: 92, paddingTop: 4}}>
        {matchesList.length > 0 ? (
          <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, gap: 10}} style={{flexGrow: 0, flexShrink: 0}}>
            {matchesList.map(c => (
              <Tap key={`${c.id}`} onPress={() => setNumber(digitsOnly(c.number))} onLongPress={() => contactUI.openContact(c.contactId)} scaleTo={0.96} accessibilityRole="button" accessibilityLabel={`${c.name}, ${formatNumber(c.number)}. Tap to use this number.`}>
                <View style={{height: 56, borderRadius: 28, backgroundColor: t.round, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 8}}>
                  <Avatar name={c.name} uri={c.photoUri} size={40} />
                  <View style={{marginLeft: 10, marginRight: 12, maxWidth: 150}}>
                    <Highlighted text={c.name} range={t9Range(number, c.name)} strong={t.primary} style={{color: t.text, fontSize: 16, fontWeight: '600'}} />
                    <Highlighted text={formatNumber(c.number)} range={digitRange(number, formatNumber(c.number))} strong={t.primary} style={{color: t.sub, fontSize: 14}} />
                  </View>
                  <Tap onPress={() => call(c.number)} accessibilityRole="button" accessibilityLabel={`Call ${c.name}`} hitSlop={6} style={{width: 40, height: 40, borderRadius: 20, backgroundColor: t.green, alignItems: 'center', justifyContent: 'center'}}>
                    <Icon name="phoneFill" size={19} color="#fff" />
                  </Tap>
                </View>
              </Tap>
            ))}
          </ScrollView>
        ) : (
          <View style={{alignItems: 'center'}}>
            {enough && info?.kind !== 'emergency' ? (
              <Tap onPress={() => contactUI.offerAdd(number)} accessibilityRole="button" accessibilityLabel="Add to contacts" hitSlop={8}>
                <Text style={{color: t.primary, fontSize: 17}}>Add Number</Text>
              </Tap>
            ) : null}
            {info && info.kind !== 'unknown' ? (
              <Text style={{color: info.kind === 'emergency' ? t.red : t.sub, fontSize: info.kind === 'emergency' ? 17 : 15, marginTop: 4}} numberOfLines={1}>{info.flag ? `${info.flag}  ${info.label}` : info.label}</Text>
            ) : null}
          </View>
        )}
      </View>
    </View>
  );

  return (
    <View style={{flex: 1, flexDirection: landscape ? 'row' : 'column', paddingBottom: barSpace - (landscape ? 6 : 14)}}>
      {display}
      <View style={{justifyContent: 'center', paddingHorizontal: 8, paddingTop: landscape ? room : 0}}>{pad}</View>
      <TopBar room={room} right={<IconBtn glass icon="settings" label="Settings" onPress={() => onSettings?.()} />} />
      <Confirm visible={speedAsk !== null} title={`Speed dial ${speedAsk ?? ''}`} message="No one is on this key yet. Press and hold a favourite, then choose Speed Dial Key." onCancel={() => setSpeedAsk(null)} cancel="OK" />
    </View>
  );
}
