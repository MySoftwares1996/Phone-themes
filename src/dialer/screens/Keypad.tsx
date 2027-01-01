import {memo, useEffect, useMemo, useRef, useState} from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { feel } from '../../design/feel';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text, TextInput} from '../../design/systemFont';
import {Avatar, Confirm, Glass, Glow, Grad} from '../components/ui';
import {Icon} from '../components/Icon';
import {Tap} from '../components/Tap';
import {BAR_SPACE} from '../components/GlassBar';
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

/** One glass key. Memoised so typing re-renders only the number, not all 12 keys. */
const Key = memo(function Key({t, d, letters, size, onPress, onLongPress}: {t: Palette; d: string; letters: string; size: number; onPress: (d: string) => void; onLongPress: (d: string) => void}) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={d === '1' ? '1, hold for voicemail' : d === '0' ? '0, hold for plus' : d}
      onPress={() => onPress(d)}
      onLongPress={() => onLongPress(d)}
      delayLongPress={450}
      scaleTo={0.88}
      style={{marginHorizontal: size * 0.14}}>
      <Glass radius={size / 2} style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}>
        <Text style={{color: t.text, fontSize: size * 0.43, lineHeight: size * 0.5, fontWeight: '400'}}>{d}</Text>
        <Text style={{color: t.sub, fontSize: 12, fontWeight: '700', letterSpacing: 1.8, lineHeight: 16, minHeight: 16}}>{d === '1' ? '' : letters}</Text>
        {d === '1' ? <View style={{position: 'absolute', bottom: size * 0.14}}><Icon name="voicemail" size={12} color={t.sub} /></View> : null}
      </Glass>
    </Tap>
  );
});

/** The typed part shown in bold accent, the rest plain. */
function Highlighted({text, range, style, strong}: {text: string; range: [number, number] | null; style: object; strong: string}) {
  const [a, b, c] = splitAt(text, range);
  return (
    <Text style={style} numberOfLines={1}>
      {a}
      <Text style={{color: strong, fontWeight: '800'}}>{b}</Text>
      {c}
    </Text>
  );
}

export function KeypadScreen({request}: {request?: {number: string; seq: number}}) {
  const t = useTheme();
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

  const size = landscape ? Math.min(58, (height - 110) / 5) : Math.min(78, (width - 60) / 3.6, (height - 360) / 6.1);
  const callSize = size * 0.98;
  const pad = (
    <View style={{alignItems: 'center'}}>
      {[0, 1, 2, 3].map(r => (
        <View key={r} style={{flexDirection: 'row', marginVertical: size * 0.08}}>
          {KEYS.slice(r * 3, r * 3 + 3).map(([d, letters]) => (
            <Key key={d} t={t} d={d} letters={letters} size={size} onPress={press} onLongPress={longPress} />
          ))}
        </View>
      ))}
      <View style={{flexDirection: 'row', alignItems: 'center', marginTop: size * 0.16}}>
        <View style={{width: size, marginHorizontal: size * 0.14, alignItems: 'center'}}>
          {number.length >= 3 && matchesList.length === 0 ? (
            <Tap onPress={() => contactUI.offerAdd(number)} accessibilityRole="button" accessibilityLabel="Add to contacts" hitSlop={8} style={{padding: 10}}>
              <Icon name="userPlus" size={26} color={t.primary} />
            </Tap>
          ) : null}
        </View>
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
          scaleTo={0.9}
          style={{marginHorizontal: size * 0.14}}>
          <Glow color={t.green} size={callSize} opacity={0.5} />
          <View style={{width: callSize, height: callSize, borderRadius: callSize / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: t.green}}>
            <Grad from="#5BE07E" to={t.greenDeep} />
            <Icon name="phoneFill" size={callSize * 0.4} color="#fff" />
          </View>
        </Tap>
        <View style={{width: size, marginHorizontal: size * 0.14, alignItems: 'center'}}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete digit, hold to clear"
            onPress={() => setNumber(n => n.slice(0, -1))}
            onLongPress={() => setNumber('')}
            disabled={!number}
            hitSlop={10}
            style={({pressed}) => ({width: 56, height: 56, alignItems: 'center', justifyContent: 'center', opacity: number ? (pressed ? 0.5 : 1) : 0})}>
            <Icon name="backspace" size={28} color={t.sub} />
          </Pressable>
        </View>
      </View>
    </View>
  );

  const display = (
    <View style={{flex: 1, justifyContent: 'flex-end', paddingBottom: 8}}>
      {matchesList.length > 0 ? (
        <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal: 16, gap: 10}} style={{flexGrow: 0, flexShrink: 0, marginBottom: 6}}>
          {matchesList.map(c => (
            <Tap key={`${c.id}`} onPress={() => setNumber(digitsOnly(c.number))} onLongPress={() => contactUI.openContact(c.contactId)} scaleTo={0.96} accessibilityRole="button" accessibilityLabel={`${c.name}, ${formatNumber(c.number)}. Tap to use this number.`}>
              <Glass radius={20} style={{width: 206, flexDirection: 'row', alignItems: 'center', paddingLeft: 10, paddingRight: 6, paddingVertical: 9}}>
                <Avatar name={c.name} uri={c.photoUri} size={38} />
                <View style={{flex: 1, marginLeft: 10}}>
                  <Highlighted text={c.name} range={t9Range(number, c.name)} strong={t.primary} style={{color: t.text, fontSize: 15, fontWeight: '600'}} />
                  <Highlighted text={formatNumber(c.number)} range={digitRange(number, formatNumber(c.number))} strong={t.primary} style={{color: t.sub, fontSize: 13, marginTop: 1}} />
                </View>
                <Tap onPress={() => call(c.number)} accessibilityRole="button" accessibilityLabel={`Call ${c.name}`} hitSlop={6} style={{width: 36, height: 36, borderRadius: 18, backgroundColor: t.green, alignItems: 'center', justifyContent: 'center'}}>
                  <Icon name="phoneFill" size={17} color="#fff" />
                </Tap>
              </Glass>
            </Tap>
          ))}
        </ScrollView>
      ) : null}
      <TextInput
        value={number}
        onChangeText={v => setNumber(cleanPasted(v))}
        showSoftInputOnFocus={false}
        contextMenuHidden={false}
        accessibilityLabel="Phone number"
        placeholder=""
        style={{color: t.text, fontSize: number.length > 15 ? 26 : number.length > 11 ? 32 : 40, fontWeight: '500', textAlign: 'center', paddingVertical: 2, paddingHorizontal: 20, letterSpacing: 0.5}}
      />
      <View style={{height: 34, justifyContent: 'center'}}>
        {info && info.kind !== 'unknown' ? (
          <View style={{alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: t.fill, borderRadius: 14, paddingHorizontal: 12, height: 28}}>
            {info.flag ? <Text style={{fontSize: 14, marginRight: 6}}>{info.flag}</Text> : null}
            <Text style={{color: info.kind === 'emergency' ? t.red : t.sub, fontSize: 13, fontWeight: '600'}} numberOfLines={1}>{info.label}</Text>
          </View>
        ) : number.length >= 3 && matchesList.length === 0 ? (
          <Pressable onPress={() => contactUI.offerAdd(number)} hitSlop={8} style={{alignSelf: 'center'}}>
            <Text style={{color: t.primary, fontSize: 15, fontWeight: '600'}}>Add Number</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={{flex: 1, flexDirection: landscape ? 'row' : 'column', paddingBottom: BAR_SPACE - (landscape ? 6 : 36)}}>
      {display}
      <View style={{justifyContent: 'center', paddingHorizontal: 8}}>{pad}</View>
      <Confirm visible={speedAsk !== null} title={`Speed dial ${speedAsk ?? ''}`} message="No one is on this key yet. On Favourites, press and hold someone, then choose Speed Dial Key." onCancel={() => setSpeedAsk(null)} cancel="OK" />
    </View>
  );
}
