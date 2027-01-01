import {useMemo, useState} from 'react';
import {Image, ScrollView, StyleSheet, View, useWindowDimensions} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {ActionSheet, Avatar, Button, Cell, ContextMenu, Empty, Glass, Grad, Group, IconBtn, Poster, SheetAction} from '../components/ui';
import {Icon} from '../components/Icon';
import {Tap} from '../components/Tap';
import {BAR_SPACE, useBar} from '../components/GlassBar';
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
const GAP = 12;

export function FavouritesScreen({onOpenContacts}: {onOpenContacts: () => void}) {
  const t = useTheme();
  const {contacts, index, reload, ready} = useData();
  const {call} = useDial();
  const contactUI = useContactUI();
  const {get, set} = usePrefs();
  const {width} = useWindowDimensions();
  const cols = width > 700 ? 4 : 2;
  const card = Math.floor((width - 32 - GAP * (cols - 1)) / cols);
  const [menu, setMenu] = useState<ContactPerson | null>(null);
  const [speedFor, setSpeedFor] = useState<ContactPerson | null>(null);
  const {onScroll} = useBar();

  const favs = useMemo(() => toPeople(contacts).filter(p => p.starred), [contacts]);
  const speed = DIGITS.map(d => ({digit: d, number: get(`speed_${d}`) as string | null})).filter((s): s is {digit: number; number: string} => !!s.number);
  const keyOf = (n: string) => DIGITS.find(d => {
    const v = get(`speed_${d}`) as string | null;
    return !!v && sameNumber(v, n);
  });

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
        {label: 'Open Contact', icon: 'person', onPress: () => contactUI.openContact(menu.contactId), divider: true},
        {label: 'Speed Dial Key…', icon: 'keypad', onPress: () => setSpeedFor(menu)},
        {label: 'Remove from Favourites', icon: 'star', destructive: true, onPress: () => setStar(menu, false), divider: true},
      ]
    : [];

  return (
    <ScrollView {...SOFT_SCROLL} onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={{paddingBottom: BAR_SPACE}}>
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
        <View style={{flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingTop: 8, gap: GAP}}>
          {favs.map(p => {
            const k = keyOf(p.numbers[0]);
            return (
              <Tap
                key={p.contactId}
                onPress={() => call(p.numbers[0])}
                onLongPress={() => setMenu(p)}
                delayLongPress={380}
                scaleTo={0.96}
                accessibilityRole="button"
                accessibilityLabel={`Call ${p.name}`}
                accessibilityHint="Press and hold for more options"
                style={{width: card, height: card * 1.18, borderRadius: 28, overflow: 'hidden'}}>
                <Poster colors={meshFor(p.name)} lite shade={0.42} style={StyleSheet.absoluteFill}>
                  {p.photoUri ? <Image source={{uri: p.photoUri}} fadeDuration={0} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
                  {p.photoUri ? <View style={[StyleSheet.absoluteFill, {backgroundColor: 'rgba(0,0,0,0.12)'}]} /> : null}
                  {/* A dark fade at the bottom keeps the name readable on any photo, even a white shirt. */}
                  {p.photoUri ? <View style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: '48%'}}><Grad from="rgba(0,0,0,0)" to="rgba(0,0,0,0.72)" /></View> : null}
                </Poster>
                {!p.photoUri ? (
                  <View style={[StyleSheet.absoluteFill, {alignItems: 'center', justifyContent: 'center', paddingBottom: 40}]}>
                    <Text style={{color: 'rgba(255,255,255,0.95)', fontSize: card * 0.32, fontWeight: '800', letterSpacing: -1}}>{initialsOf(p.name)}</Text>
                  </View>
                ) : null}
                <View style={{position: 'absolute', top: 10, right: 10}}>
                  <Tap onPress={() => setMenu(p)} accessibilityRole="button" accessibilityLabel={`Options for ${p.name}`} hitSlop={6} scaleTo={0.9}>
                    <View style={{width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.42)', alignItems: 'center', justifyContent: 'center'}}>
                      <Icon name="more" size={17} color="#fff" />
                    </View>
                  </Tap>
                </View>
                <View style={{position: 'absolute', left: 14, right: 14, bottom: 12}}>
                  <Text style={{color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: -0.3}} numberOfLines={1}>{p.name}</Text>
                  <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 2}}>
                    <Icon name="phoneFill" size={12} color="rgba(255,255,255,0.85)" />
                    <Text style={{color: 'rgba(255,255,255,0.85)', fontSize: 13, marginLeft: 4, flex: 1}} numberOfLines={1}>{k ? `Speed dial ${k}` : formatNumber(p.numbers[0])}</Text>
                  </View>
                </View>
              </Tap>
            );
          })}
          <Tap onPress={add} scaleTo={0.96} accessibilityRole="button" accessibilityLabel="Add favourite" style={{width: card, height: card * 1.18}}>
            <Glass radius={28} style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
              <View style={{width: 54, height: 54, borderRadius: 27, backgroundColor: t.tint, alignItems: 'center', justifyContent: 'center'}}>
                <Icon name="plus" size={28} color={t.primary} />
              </View>
              <Text style={{color: t.primary, fontSize: 15.5, fontWeight: '700', marginTop: 10}}>Add</Text>
            </Glass>
          </Tap>
        </View>
      )}

      {speed.length > 0 ? (
        <Group header="Speed dial" footer="Press and hold the number on the keypad to call." style={{marginTop: 10}}>
          {speed.map(s => {
            const c = index.find(s.number);
            return (
              <Cell
                key={s.digit}
                left={
                  <View style={{marginRight: 13}}>
                    <Avatar name={c?.name ?? null} uri={c?.photoUri} size={36} />
                    <View style={{position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: t.solid}}>
                      <Text style={{color: '#fff', fontSize: 12.5, fontWeight: '800'}}>{s.digit}</Text>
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
      ) : null}

      <ContextMenu
        visible={menu !== null}
        onClose={() => setMenu(null)}
        actions={menuActions}
        preview={
          menu ? (
            <View style={{flexDirection: 'row', alignItems: 'center', padding: 16}}>
              <Avatar name={menu.name} uri={menu.photoUri} size={54} />
              <View style={{flex: 1, marginLeft: 14}}>
                <Text style={{color: t.text, fontSize: 18, fontWeight: '700'}} numberOfLines={1}>{menu.name}</Text>
                <Text style={{color: t.sub, fontSize: 14, marginTop: 2}}>{formatNumber(menu.numbers[0])}</Text>
              </View>
            </View>
          ) : null
        }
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
    </ScrollView>
  );
}
