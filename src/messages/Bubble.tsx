import { LinearGradient } from 'expo-linear-gradient';
import { memo, useRef, useState, type ComponentRef } from 'react';
import { Animated, Image, Linking, Pressable, StyleSheet, View } from 'react-native';

import { feel } from '../design/feel';
import { SoftPressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { toast } from '../dialer/toast';
import { bitsOf, dayTime, onlyEmoji, type Line } from './logic';
import { Native, type File } from './native';
import { Icon } from './parts';
import { useArrival, type Show } from './Shows';
import { GREEN, useColors } from './theme';

const WIDEST = 230;

function Picture({ file, onOpen }: { file: File; onOpen: (f: File) => void }) {
  const [ratio, setRatio] = useState(1);
  return (
    <SoftPressable accessibilityRole="imagebutton" accessibilityLabel="Picture" onPress={() => onOpen(file)}>
      <Image source={{ uri: file.uri }} onLoad={(e) => { const s = e.nativeEvent.source; if (s?.width && s?.height) setRatio(Math.min(1.9, Math.max(0.6, s.width / s.height))); }} style={{ width: ratio >= 1 ? WIDEST : WIDEST * Math.max(0.72, ratio), aspectRatio: ratio, borderRadius: 21, backgroundColor: 'rgba(120,120,128,0.25)' }} />
    </SoftPressable>
  );
}

function CopyCode({ code }: { code: string }) {
  const c = useColors();
  const [copied, setCopied] = useState(false);
  return (
    <SoftPressable accessibilityRole="button" accessibilityLabel={`Copy ${code}`} onPress={() => { Native.copy(code); feel('done'); setCopied(true); setTimeout(() => setCopied(false), 1800); }} style={[styles.code, { backgroundColor: copied ? 'rgba(45,184,79,0.16)' : c.tint }]}>
      <Icon name={copied ? 'checkmark' : 'copy-outline'} size={16} color={copied ? c.green : c.blue} />
      <Text style={{ fontSize: 14.5, fontWeight: '600', color: copied ? c.green : c.blue }}>{copied ? 'Copied' : `Copy ${code}`}</Text>
    </SoftPressable>
  );
}
export { CopyCode };

const open = (url: string) => Linking.openURL(url).catch(() => toast('Nothing on this phone opens that'));

function Words({ text, color, mine }: { text: string; color: string; mine: boolean }) {
  const c = useColors();
  return (
    <Text style={[styles.words, { color }]}>
      {bitsOf(text).map((b, i) => (b.url ? <Text key={i} accessibilityRole="link" onPress={() => open(b.url!)} style={{ textDecorationLine: 'underline', color: mine ? '#fff' : c.blue }}>{b.text}</Text> : b.text))}
    </Text>
  );
}

type Props = {
  line: Line;
  heart?: string;
  /** Came or went while the chat was open: only these move. */
  fresh: boolean;
  show: Show | null;
  /** "Delivered" stands under the newest of mine. */
  last: boolean;
  delivered: boolean;
  sim: string;
  /** In a group: who writes. */
  from: string | null;
  now: number;
  onHold: (line: Line, y: number) => void;
  onHeart: (line: Line) => void;
  onAgain: (line: Line) => void;
  onPicture: (f: File) => void;
};

/** One message, with the time over it and what became of it under it. */
export const Bubble = memo(function Bubble({ line: m, heart, fresh, show, last, delivered, sim, from, now, onHold, onHeart, onAgain, onPicture }: Props) {
  const c = useColors();
  const arrival = useArrival(show, fresh);
  const place = useRef<ComponentRef<typeof View>>(null);
  const tapped = useRef(0);
  const large = onlyEmoji(m.text) && !m.files?.length;
  const hold = () => {
    feel('hold');
    place.current?.measureInWindow((_x, y) => onHold(m, y));
  };
  // Twice: a heart, as on an iPhone.
  const press = () => {
    if (Date.now() - tapped.current < 300) onHeart(m);
    tapped.current = Date.now();
  };
  const failed = m.state === 'failed';
  const under = failed ? 'Not sent. Tap to try again' : last && m.mine ? (m.state === 'sending' ? 'Sending…' : m.state === 'delivered' && delivered ? 'Delivered' : 'Sent') : null;
  const words = m.text || (m.files?.length ? '' : m.state === 'waits' ? '' : m.subject || ' ');
  const status = failed ? 'Not sent' : m.mine ? m.state : from ?? '';
  return (
    <View>
      {m.day && <Text style={[styles.day, { color: c.dim, backgroundColor: c.dark ? '#17171B' : '#E9E8F2' }]}>{`Text Message${sim ? ` · ${sim}` : ''}\n${dayTime(m.at, now)}`}</Text>}
      {from && m.gap && <Text style={[styles.from, { color: c.dim }]}>{from}</Text>}
      <Animated.View style={[{ alignSelf: m.mine ? 'flex-end' : 'flex-start', marginTop: heart ? 22 : m.gap ? 12 : 5, maxWidth: '78%', transformOrigin: m.mine ? 'bottom right' : 'bottom left', alignItems: m.mine ? 'flex-end' : 'flex-start', gap: 3 }, arrival]}>
        <View ref={place} collapsable={false} style={{ alignItems: m.mine ? 'flex-end' : 'flex-start', gap: 3 }}>
          {m.files?.map((f) =>
            f.type.startsWith('image/') ? <Picture key={f.uri} file={f} onOpen={onPicture} /> : (
              <SoftPressable key={f.uri} accessibilityRole="button" onPress={() => open(f.uri)} style={[styles.bubble, styles.file, { backgroundColor: c.bubble }]}>
                <Icon name={f.type.startsWith('audio/') ? 'musical-notes' : f.type.startsWith('video/') ? 'videocam' : 'document'} size={21} color={c.ink} />
                <Text numberOfLines={1} style={{ color: c.ink, fontSize: 16 }}>{f.type.startsWith('audio/') ? 'Sound' : f.type.startsWith('video/') ? 'Video' : f.name || 'File'}</Text>
              </SoftPressable>
            ),
          )}
          {m.state === 'waits' && (
            <SoftPressable accessibilityRole="button" onPress={() => onAgain(m)} style={[styles.bubble, styles.file, { backgroundColor: c.bubble }]}>
              <Icon name="cloud-download-outline" size={22} color={c.blue} />
              <Text style={{ color: c.blue, fontSize: 16 }}>Picture message. Tap to get it</Text>
            </SoftPressable>
          )}
          {!!words && (
            <Pressable accessibilityLabel={`${m.text}. ${status}`} accessibilityActions={[{ name: 'longpress' }]} onAccessibilityAction={hold} onLongPress={hold} delayLongPress={320} onPress={failed ? () => onAgain(m) : press}>
              {large ? <Text style={styles.large}>{m.text}</Text> : m.mine ? (
                // The shadow on a view of its own: the gradient's own view does not draw one.
                <View style={[styles.mine, styles.glow]}>
                  <LinearGradient colors={GREEN} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.bubble, styles.mine]}><Words text={words} color="#fff" mine /></LinearGradient>
                </View>
              ) : (
                <View style={[styles.bubble, styles.theirs, { backgroundColor: c.bubble, boxShadow: c.lift }]}><Words text={words} color={c.ink} mine={false} /></View>
              )}
            </Pressable>
          )}
          {!!heart && (
            <View pointerEvents="none" accessibilityLabel={`Your sign: ${heart}`} style={[styles.heart, m.mine ? { left: -13 } : { right: -13 }, { backgroundColor: c.blue, borderColor: c.page }]}>
              <Text allowFontScaling={false} style={{ fontSize: 15 }}>{heart}</Text>
            </View>
          )}
        </View>
        {m.code ? <CopyCode code={m.code} /> : null}
      </Animated.View>
      {under && <Text onPress={failed ? () => onAgain(m) : undefined} style={[styles.under, { color: failed ? c.red : c.dim }]}>{under}</Text>}
    </View>
  );
});

const styles = StyleSheet.create({
  words: { fontSize: 17, lineHeight: 22 },
  bubble: { paddingVertical: 10, paddingHorizontal: 15, borderRadius: 23, overflow: 'hidden' },
  mine: { borderRadius: 23, borderBottomRightRadius: 9 },
  theirs: { borderBottomLeftRadius: 9 },
  glow: { boxShadow: '0px 5px 14px rgba(39,169,107,0.28)' },
  file: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  large: { fontSize: 46, lineHeight: 60 },
  day: { alignSelf: 'center', textAlign: 'center', fontSize: 12.5, lineHeight: 16, fontWeight: '500', marginTop: 16, marginBottom: 6, paddingVertical: 5, paddingHorizontal: 13, borderRadius: 13, overflow: 'hidden' },
  from: { fontSize: 12.5, marginLeft: 14, marginTop: 8, marginBottom: -5 },
  under: { alignSelf: 'flex-end', fontSize: 12, fontWeight: '500', marginTop: 3, marginRight: 4 },
  heart: { position: 'absolute', top: -20, width: 36, height: 34, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  code: { flexDirection: 'row', gap: 6, alignItems: 'center', height: 32, borderRadius: 16, paddingHorizontal: 13, marginTop: 3 },
});
