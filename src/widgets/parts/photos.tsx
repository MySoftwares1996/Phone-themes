import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../../modules/launcher-kit';
import { runBackLayer } from '../../backStack';
import { askChoice, ChoiceSheet } from '../../components/help/choice';
import { Pill } from '../../components/editParts';
import { BarWords } from '../../design/BarWords';
import { feel } from '../../design/feel';
import { Popup } from '../../design/Popup';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { addWidgetPhotos, tidyWidgetPhotos } from '../../wallpaper/choose';
import { Small } from '../../wallpaper/Picture';
import { Swap, useReady } from '../../wallpaper/Swap';
import { changeTurns, NO_TURNS, PACE_NAMES, PACES, readTurns, turnOf, useTurnTime, useUnlocks, type Turns } from '../../wallpaper/turns';
import { WALLPAPERS } from '../../wallpaper/wallpapers';
import { noteKey, useStored } from '../personalData';
import { Beside, Cap, easy, LOW, MUTED, NARROW, roomOf, scaleOf, Shell, styles, type WidgetProps } from './shared';

const TINT = '#7FE3DD';

function Photo({ uri, onGone }: { uri: string; onGone: () => void }) {
  return <Image source={{ uri }} onLoad={useReady()} onError={onGone} resizeMode="cover" fadeDuration={0} style={StyleSheet.absoluteFill} />;
}

/** Photos of one's own that take turns. A tap shows them whole, and there they are chosen too. */
export function PhotosWidget({ widget, width, height, editing, onLongPress }: WidgetProps) {
  const [saved, save] = useStored<Turns>(noteKey(widget.id), NO_TURNS);
  const turns = useMemo(() => readTurns(saved), [saved]);
  const [open, setOpen] = useState(false);
  /** Not to be read: its file is gone, as after "Clear storage". */
  const [gone, setGone] = useState('');
  useUnlocks();
  const up = turnOf(turns, useTurnTime(turns.pace));
  const s = scaleOf(height);
  const low = height < LOW;
  const narrow = low && width < NARROW;
  const icon = <Ionicons name="images" size={26} color={TINT} />;
  // In the list of widgets, where nothing is chosen yet: what it will look like.
  const sample = widget.id.startsWith('preview-');
  const shown = sample || (!!up && up !== gone);
  const frame = { width, height, onLongPress, editing, onPress: () => setOpen(true) };
  return (
    <>
      {shown ? (
        <Shell
          {...frame}
          fixed
          label={sample ? 'Photos' : `Photos, ${turns.ids.length} chosen`}
          decor={
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              {sample ? <Small of={WALLPAPERS[0]} width={width} height={height} /> : <Swap id={up} of={up} parts={1} draw={(uri) => <Photo uri={uri} onGone={() => setGone(uri)} />} />}
            </View>
          }
        >
          {null}
        </Shell>
      ) : (
        <Shell {...frame} label="Photos, tap to choose" style={narrow ? styles.centerBoth : low ? styles.low : styles.between}>
          {narrow ? (
            icon
          ) : low ? (
            <Beside sign={icon} title="Photos" text="Tap to choose" room={roomOf(width, height)} />
          ) : (
            <>
              <Cap text="Photos" color={TINT} s={s} icon="images" />
              <Text numberOfLines={2} style={{ color: MUTED, fontSize: easy(13 * s) }}>
                Tap to choose your photos
              </Text>
            </>
          )}
        </Shell>
      )}
      {open && <PhotosPage id={widget.id} turns={turns} up={up} onChange={save} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The photos whole, one beside the other, with what can be done with them at the foot. */
function PhotosPage({ id, turns, up, onChange, onClose }: { id: string; turns: Turns; up: string; onChange: (turns: Turns) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { ids, pace, mixed } = turns;
  const [at, setAt] = useState(Math.max(0, ids.indexOf(up)));
  /** Made anew to begin at another one: `from`. */
  const [list, setList] = useState({ key: 0, from: at });
  const [busy, setBusy] = useState(false);
  const page = Math.min(at, Math.max(0, ids.length - 1));
  const change = (patch: Partial<Turns>) => onChange(changeTurns(turns, patch, new Date()));

  // A moment passes until they are all there: added to those that are there by then.
  const latest = useRef(turns);
  useEffect(() => {
    latest.current = turns;
  }, [turns]);
  const add = async () => {
    if (busy) return;
    setBusy(true);
    const more = await addWidgetPhotos(id);
    setBusy(false);
    const was = latest.current;
    // Nothing chosen, and nothing there to look at.
    if (!more.length) return void (was.ids.length || onClose());
    onChange(changeTurns(was, { ids: [...was.ids, ...more] }, new Date()));
    setAt(was.ids.length);
    setList((l) => ({ key: l.key + 1, from: was.ids.length }));
  };
  // Nothing to look at yet: straight to the gallery.
  const begin = useRef(add);
  useEffect(() => {
    if (!latest.current.ids.length) void begin.current();
    const home = LauncherKit?.addListener?.('onHomePress', onClose);
    return () => {
      home?.remove?.();
      tidyWidgetPhotos(id, latest.current.ids);
    };
    // Once, for as long as the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = () => {
    feel('tap');
    setAt(Math.min(page, ids.length - 2));
    change({ ids: ids.filter((_, i) => i !== page) });
  };
  const askPace = () => {
    // Without the launcher's lock screen it does not hear of an unlock.
    const paces = PACES.filter((p) => p !== 'unlock' || p === pace || !!LauncherKit?.isLockServiceOn?.());
    askChoice({ title: 'Change photo', options: paces.map((p) => ({ name: PACE_NAMES[p] })), at: paces.indexOf(pace), onPick: (i) => change({ pace: paces[i] }) });
  };
  return (
    <Popup animationType="fade" navigationBarTranslucent onRequestClose={() => void (runBackLayer() || onClose())}>
      <BarWords />
      <View style={local.page}>
        {ids.length ? (
          <FlatList
            key={list.key}
            data={ids}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={list.from}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            initialNumToRender={1}
            windowSize={3}
            keyExtractor={(uri) => uri}
            onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item, index }) => (
              <Image accessible accessibilityLabel={`Photo ${index + 1} of ${ids.length}`} source={{ uri: item }} resizeMode="contain" style={{ width, height }} />
            )}
          />
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Choose photos" onPress={add} style={local.empty}>
            <Ionicons name="images" size={54} color={TINT} />
            <Text style={local.emptyText}>{busy ? 'Adding your photos…' : 'Choose photos'}</Text>
          </Pressable>
        )}
        {/* The words and buttons over a bright photo stand on a soft shade. */}
        {ids.length > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, local.shade]} />}
        <View style={[local.top, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Text style={local.count}>{ids.length ? `${page + 1} of ${ids.length}` : ''}</Text>
          <Pill title="Done" onPress={onClose} solid />
        </View>
        {ids.length > 0 && (
          <View style={[local.foot, { bottom: insets.bottom + 20 }]} pointerEvents="box-none">
            {ids.length > 1 && (
              <View style={local.tools}>
                <Pill title={PACE_NAMES[pace]} label={`Change photo: ${PACE_NAMES[pace]}`} onPress={askPace} />
                <Pill
                  title="Mixed order"
                  solid={mixed}
                  onPress={() => {
                    feel('tap');
                    change({ mixed: !mixed });
                  }}
                />
              </View>
            )}
            <View style={local.tools}>
              <Pill title={busy ? 'Adding…' : '+ Add photos'} label="Add photos" onPress={add} />
              <Pill title="Take out" label="Take this photo out" onPress={remove} />
            </View>
          </View>
        )}
      </View>
      <ChoiceSheet />
    </Popup>
  );
}

const local = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000000' },
  shade: { experimental_backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 78%, rgba(0,0,0,0.4) 100%)' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  emptyText: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  top: { position: 'absolute', left: 20, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  foot: { position: 'absolute', left: 16, right: 16, alignItems: 'center', gap: 10 },
  tools: { flexDirection: 'row', gap: 10 },
});
