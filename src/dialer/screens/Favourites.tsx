import {ReactNode, useMemo, useState} from 'react';
import {ScrollView, View, useWindowDimensions} from 'react-native';
import {SOFT_SCROLL} from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {ActionSheet, Avatar, Button, Cell, ContextMenu, Empty, Group, IconBtn, LargeTitle, Picture, Poster, SheetAction, TOP_BAR, TopBar, useUnder} from '../components/ui';
import {Icon, IconName} from '../components/Icon';
import {Tap} from '../components/Tap';
import {useBar, useBarSpace} from '../components/GlassBar';
import {useTopRoom} from '../components/insets';
import {useContactUI} from '../contacts/ContactUI';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Native} from '../native';
import {usePrefs} from '../prefs';
import {P, ask} from '../permissions';
import {toast} from '../toast';
import {meshFor, useTheme} from '../theme';
import {ContactPerson, toPeople} from '../logic/contacts';
import {initialsOf} from '../logic/contactForm';
import {formatNumber, sameNumber} from '../logic/dial';

const DIGITS = [2, 3, 4, 5, 6, 7, 8, 9];

/** Everything to do with favourites: who they are, and the menus to call, move and remove them. `overlays` belongs on the page. */
export function useFavourites() {
  const {contacts, index, reload} = useData();
  const {call} = useDial();
  const contactUI = useContactUI();
  const {get, set} = usePrefs();
  const [menu, setMenu] = useState<ContactPerson | null>(null);
  const [speedFor, setSpeedFor] = useState<ContactPerson | null>(null);
  const favs = useMemo(() => toPeople(contacts).filter(p => p.starred), [contacts]);

  const setStar = async (p: ContactPerson, on: boolean) => {
    const ok = ((await Native.hasPermission(P.WRITE_CONTACTS)) || (await ask(P.WRITE_CONTACTS))) && (await Native.setStarred(p.contactId, on));
    if (ok) reload();
    else toast('Allow contacts access to change favourites.');
  };
  const add = () => contactUI.pickContact('Add Favourite', p => setStar(p, true));

  const menuActions: SheetAction[] = menu
    ? [
        {label: 'Call', icon: 'phoneFill', onPress: () => call(menu.numbers[0])},
        {label: 'Message', icon: 'messageFill', onPress: () => Native.sendSms(menu.numbers[0])},
        {label: 'Open Contact', icon: 'personCircle', onPress: () => contactUI.openContact(menu.contactId), divider: true},
        {label: 'Speed Dial Key…', icon: 'grid', onPress: () => setSpeedFor(menu)},
        {label: 'Remove from Favourites', icon: 'star', destructive: true, onPress: () => setStar(menu, false), divider: true},
      ]
    : [];

  const overlays = (
    <>
      <ContextMenu
        visible={menu !== null}
        onClose={() => setMenu(null)}
        actions={menuActions}
        preview={menu ? <PersonPreview name={menu.name} uri={menu.photoUri} line={formatNumber(menu.numbers[0])} /> : null}
      />
      <ActionSheet
        visible={speedFor !== null}
        onClose={() => setSpeedFor(null)}
        title={speedFor ? `Speed dial key for ${speedFor.name}` : undefined}
        message="Press and hold this key on the keypad to call."
        actions={DIGITS.map(d => {
          const cur = get(`speed_${d}`) as string | null;
          const mine = !!speedFor && !!cur && sameNumber(cur, speedFor.numbers[0]);
          const other = cur && !mine ? index.find(cur)?.name ?? formatNumber(cur) : null;
          return {
            label: other ? `${d} · replaces ${other}` : String(d),
            checked: mine,
            onPress: () => {
              if (!speedFor) return;
              // One key per person: clear any other key they had.
              DIGITS.forEach(o => {
                const v = get(`speed_${o}`) as string | null;
                if (o !== d && v && sameNumber(v, speedFor.numbers[0])) set(`speed_${o}`, null);
              });
              set(`speed_${d}`, mine ? null : speedFor.numbers[0]);
            },
          };
        })}
      />
    </>
  );
  return {favs, add, remove: (p: ContactPerson) => setStar(p, false), openMenu: setMenu, overlays};
}

/** Who a long-press menu is about, lifted out over the page. */
export function PersonPreview({name, uri, line, children}: {name: string; uri: string | null; line: string; children?: ReactNode}) {
  const t = useTheme();
  return (
    <>
      <View style={{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16}}>
        <Avatar name={name} uri={uri} size={54} />
        <View style={{flex: 1, marginLeft: 14}}>
          <Text style={{color: t.text, fontSize: 19, fontWeight: '600'}} numberOfLines={1}>{name}</Text>
          <Text style={{color: t.sub, fontSize: 15, marginTop: 1}} numberOfLines={1}>{line}</Text>
        </View>
      </View>
      {children}
    </>
  );
}

/** "Ravi" for Ravi Kumar, but "Dr. Mehta" whole. */
function shortName(name: string) {
  const words = name.trim().split(/\s+/);
  let n = 1;
  while (n < words.length && (words[n - 1].endsWith('.') || words.slice(0, n).join(' ').length < 3)) n++;
  return words.slice(0, n).join(' ');
}

/** What a favourite stands on: the picture, or the person's colours with the first letters, with a little of that colour under it. */
function Tile({p, width, height}: {p: ContactPerson; width: number; height: number}) {
  const colors = meshFor(p.name);
  const round = Math.round(width * 0.235);
  return (
    <View style={{width, height, borderRadius: round, boxShadow: `0px 5px 14px ${colors[4]}40`}}>
      {p.photoUri ? (
        <Picture uri={p.photoUri} contactId={p.contactId} style={{width, height, borderRadius: round}} />
      ) : (
        <Poster colors={colors} style={{width, height, borderRadius: round, alignItems: 'center', justifyContent: 'center'}}>
          <Text style={{color: '#fff', fontSize: width * 0.42, fontWeight: '600', opacity: 0.96}}>{initialsOf(p.name)}</Text>
        </Poster>
      )}
    </View>
  );
}

/** A tile with a small sign and the name under it. */
function Posted({label, hint, name, sign, width, onPress, onLongPress, children}: {label: string; hint?: string; name: string; sign?: IconName; width: number; onPress: () => void; onLongPress?: () => void; children: ReactNode}) {
  const t = useTheme();
  return (
    <Tap onPress={onPress} onLongPress={onLongPress} delayLongPress={380} scaleTo={0.95} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} style={{width}}>
      {children}
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 7}}>
        {sign ? <View style={{marginRight: 3.5}}><Icon name={sign} size={11} color={t.sub} /></View> : null}
        <Text style={{color: t.sub, fontSize: 13.5, flexShrink: 1}} numberOfLines={1}>{name}</Text>
      </View>
    </Tap>
  );
}

const GAP = 14;

/** The favourites as posters in one row over the calls. `editing`: each can be taken out. */
export function FavouriteRow({favs, editing, onAdd, onRemove, onMenu}: {favs: ContactPerson[]; editing: boolean; onAdd: () => void; onRemove: (p: ContactPerson) => void; onMenu: (p: ContactPerson) => void}) {
  const t = useTheme();
  const {call} = useDial();
  const {width} = useWindowDimensions();
  // Four of them fill a phone's width.
  const side = Math.min(92, (width - 40 - GAP * 3) / 4);
  const high = Math.round(side * 1.5);
  return (
    <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, gap: GAP}}>
      {favs.map(p => (
        <View key={p.contactId}>
          <Posted
            label={editing ? `Remove ${p.name} from Favourites` : `Call ${p.name}`}
            hint={editing ? undefined : 'Press and hold for more options'}
            name={shortName(p.name)}
            sign="phoneFill"
            width={side}
            onPress={() => (editing ? onRemove(p) : call(p.numbers[0]))}
            onLongPress={editing ? undefined : () => onMenu(p)}>
            <Tile p={p} width={side} height={high} />
          </Posted>
          {editing ? (
            <View pointerEvents="none" style={{position: 'absolute', left: -7, top: -7, width: 24, height: 24, borderRadius: 12, backgroundColor: t.gray, borderWidth: 2, borderColor: t.bg, alignItems: 'center', justifyContent: 'center'}}>
              <Icon name="minus" size={13} color="#fff" strokeWidth={4} />
            </View>
          ) : null}
        </View>
      ))}
      <Posted label="Add favourite" name="Add" width={side} onPress={onAdd}>
        <View style={{width: side, height: high, borderRadius: Math.round(side * 0.235), backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center'}}>
          <Icon name="plus" size={27} color={t.primary} strokeWidth={2.2} />
        </View>
      </Posted>
    </ScrollView>
  );
}

/** Who is on which key of the keypad. Nothing, while no key has anyone. */
export function SpeedDial({white}: {white?: boolean}) {
  const t = useTheme();
  const {index} = useData();
  const {call} = useDial();
  const {get, set} = usePrefs();
  const speed = DIGITS.map(d => ({digit: d, number: get(`speed_${d}`) as string | null})).filter((s): s is {digit: number; number: string} => !!s.number);
  if (!speed.length) return null;
  return (
    <Group white={white} header="Speed Dial" footer="Press and hold the number on the keypad to call." inset={70}>
      {speed.map(s => {
        const c = index.find(s.number);
        return (
          <Cell
            key={s.digit}
            left={
              <View style={{marginRight: 14}}>
                <Avatar name={c?.name ?? null} uri={c?.photoUri} size={38} />
                <View style={{position: 'absolute', right: -5, bottom: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: white && !t.dark ? t.round : t.card}}>
                  <Text style={{color: t.onPrimary, fontSize: 11.5, lineHeight: 15, fontWeight: '700'}}>{s.digit}</Text>
                </View>
              </View>
            }
            title={c?.name ?? formatNumber(s.number)}
            subtitle={c ? formatNumber(s.number) : undefined}
            onPress={() => call(s.number)}
            right={<IconBtn icon="minus" color={t.red} label={`Remove speed dial ${s.digit}`} onPress={() => set(`speed_${s.digit}`, null)} />}
          />
        );
      })}
    </Group>
  );
}

/** Favourites on a page of their own ("Classic"). */
export function FavouritesScreen({onOpenContacts, onSettings}: {onOpenContacts: () => void; onSettings: () => void}) {
  const t = useTheme();
  const {ready} = useData();
  const {call} = useDial();
  const {favs, add, openMenu, overlays} = useFavourites();
  const {width} = useWindowDimensions();
  const room = useTopRoom();
  const barSpace = useBarSpace();
  const {onScroll} = useBar();
  const [under, see] = useUnder(34);
  const cols = width > 700 ? 6 : 3;
  const side = Math.floor((width - 40 - 16 * (cols - 1)) / cols);
  return (
    <View style={{flex: 1}}>
      <ScrollView
        {...SOFT_SCROLL}
        onScroll={e => {
          see(e.nativeEvent.contentOffset.y);
          onScroll?.(e);
        }}
        scrollEventThrottle={32}
        contentContainerStyle={{paddingTop: room + TOP_BAR, paddingBottom: barSpace}}>
        <LargeTitle title="Favourites" />
        {favs.length === 0 ? (
          !ready ? null : <Empty
            icon="star"
            title="No Favourites"
            text="Keep the people you call most one tap away."
            action={
              <View style={{flexDirection: 'row', gap: 10}}>
                <Button label="Add Favourite" icon="plus" onPress={add} />
                <Button kind="gray" label="Contacts" onPress={onOpenContacts} />
              </View>
            }
          />
        ) : (
          <View style={{flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, paddingTop: 6, columnGap: 16, rowGap: 18}}>
            {favs.map(p => (
              <Posted key={p.contactId} label={`Call ${p.name}`} hint="Press and hold for more options" name={shortName(p.name)} sign="phoneFill" width={side} onPress={() => call(p.numbers[0])} onLongPress={() => openMenu(p)}>
                <Tile p={p} width={side} height={Math.round(side * 1.4)} />
              </Posted>
            ))}
          </View>
        )}
        <SpeedDial white />
      </ScrollView>
      <TopBar room={room} color={t.bg} title="Favourites" shown={under} right={<><IconBtn glass icon="settings" label="Settings" onPress={onSettings} /><IconBtn glass icon="plus" label="Add favourite" onPress={add} /></>} />
      {overlays}
    </View>
  );
}
