import React, {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import { SOFT_SCROLL } from '../../design/softScroll';
import {ContactCtx, ContactRoute, ContactUI} from './context';
import {Animated, Easing, FlatList, StyleSheet, View, useWindowDimensions} from 'react-native';
import {ActionSheet, Avatar, Row, SearchField, Sheet} from '../components/ui';
import {Aurora} from '../components/glass';
import {useData} from '../data';
import {Native, onBack} from '../native';
import {useTheme} from '../theme';
import {ContactEntry, ContactPerson, toPeople} from '../logic/contacts';
import {digitsOnly, formatNumber} from '../logic/dial';
import {ContactEditor} from './ContactEditor';
import {ContactPage} from './ContactPage';
import {glide} from '../../design/glide';
import {lasting} from '../../design/motionPrefs';
import {motion} from '../../design/tokens';

export {useContactUI} from './context';
export type {ContactRoute} from './context';

interface Page {
  key: number;
  route: ContactRoute;
  closing: boolean;
}

/**
 * Contact pages and the contact editor, stacked over the app (slide in from the right, Back closes the
 * top one). With `pages={false}` (the call screen) only the editor is available. While `covered` (a call came in
 * during editing) what is open steps aside, so it never lies over the buttons to answer; what was typed is kept.
 */
export function ContactUIProvider({children, pages = true, covered = false}: {children: React.ReactNode; pages?: boolean; covered?: boolean}) {
  const [stack, setStack] = useState<Page[]>([]);
  const [offer, setOffer] = useState<string | null>(null);
  const [picker, setPicker] = useState<{title: string; onPick: (p: ContactPerson) => void} | null>(null);
  const seq = useRef(1);

  const push = useCallback((route: ContactRoute) => {
    if (!pages && (route.kind === 'contact' || route.kind === 'number')) return;
    setStack(s => [...s, {key: seq.current++, route, closing: false}]);
  }, [pages]);
  const close = useCallback((key: number) => setStack(s => s.map(p => (p.key === key ? {...p, closing: true} : p))), []);
  const gone = useCallback((key: number) => setStack(s => s.filter(p => p.key !== key)), []);
  const replace = useCallback(
    (key: number, route: ContactRoute) => {
      if (!pages && (route.kind === 'contact' || route.kind === 'number')) return close(key);
      setStack(s => s.map(p => (p.key === key ? {key: seq.current++, route, closing: false} : p)));
    },
    [pages, close],
  );

  const api = useMemo<ContactUI>(
    () => ({
      openContact: contactId => push({kind: 'contact', contactId}),
      openNumber: (number, name) => push({kind: 'number', number, name}),
      newContact: number => push({kind: 'new', number}),
      editContact: (contactId, addNumber) => push({kind: 'edit', contactId, addNumber}),
      offerAdd: number => setOffer(number),
      pickContact: (title, onPick) => setPicker({title, onPick}),
    }),
    [push],
  );

  // Back closes the top page (registered last, so it runs before the app's own handler).
  const open = stack.filter(p => !p.closing);
  const top = open[open.length - 1];
  useEffect(() => {
    if (!top || top.route.kind === 'edit' || top.route.kind === 'new') return; // the editor asks before discarding
    const sub = onBack('dialer', () => {
      close(top.key);
      return true;
    });
    return () => sub.remove();
  }, [top, close]);

  return (
    <ContactCtx.Provider value={api}>
      {children}
      {stack.map(p => (
        <PageFrame key={p.key} closing={p.closing} hidden={covered} onGone={() => gone(p.key)}>
          {p.route.kind === 'contact' || p.route.kind === 'number' ? (
            <ContactPage route={p.route} onBack={() => close(p.key)} />
          ) : (
            <ContactEditor
              contactId={p.route.kind === 'edit' ? p.route.contactId : null}
              number={p.route.kind === 'new' ? p.route.number : p.route.addNumber}
              onCancel={() => close(p.key)}
              onSaved={id => {
                if (p.route.kind === 'new' && id > 0) return replace(p.key, {kind: 'contact', contactId: id});
                // Android can give an edited contact a new id (a changed name joins or splits it): follow it.
                const old = p.route.kind === 'edit' ? p.route.contactId : null;
                if (old != null && id > 0 && id !== old) {
                  setStack(s => s.map(x => (x.route.kind === 'contact' && x.route.contactId === old ? {...x, route: {kind: 'contact', contactId: id}} : x)));
                }
                close(p.key);
              }}
              onDeleted={() => setStack(s => s.filter(x => x.route.kind !== 'contact' || x.route.contactId !== (p.route as {contactId: number}).contactId).map(x => (x.key === p.key ? {...x, closing: true} : x)))}
            />
          )}
        </PageFrame>
      ))}
      <ActionSheet
        visible={offer !== null}
        onClose={() => setOffer(null)}
        title={offer ? formatNumber(offer) : undefined}
        actions={[
          {label: 'Create New Contact', icon: 'userPlus', onPress: () => offer && push({kind: 'new', number: offer})},
          {
            label: 'Add to Existing Contact',
            icon: 'user',
            onPress: () => {
              const n = offer;
              if (n) setPicker({title: 'Add to contact', onPick: person => push({kind: 'edit', contactId: person.contactId, addNumber: n})});
            },
          },
        ]}
      />
      <ContactPicker
        visible={picker !== null}
        title={picker?.title ?? ''}
        onClose={() => setPicker(null)}
        onPick={person => {
          const cb = picker?.onPick;
          setPicker(null);
          cb?.(person);
        }}
      />
    </ContactCtx.Provider>
  );
}

/** Full-screen page that slides in from the right and out again when closing. */
function PageFrame({children, closing, hidden, onGone}: {children: React.ReactNode; closing: boolean; hidden: boolean; onGone: () => void}) {
  const t = useTheme();
  const {width} = useWindowDimensions();
  const x = useRef(new Animated.Value(width)).current;
  useEffect(() => {
    Animated.timing(x, {toValue: 0, duration: lasting(motion.enter), easing: glide, useNativeDriver: true}).start();
  }, [x]);
  useEffect(() => {
    if (closing) Animated.timing(x, {toValue: width, duration: lasting(200), easing: Easing.in(Easing.cubic), useNativeDriver: true}).start(() => onGone());
    // onGone is stable per page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);
  return (
    <Animated.View pointerEvents={closing ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, {backgroundColor: t.bg, transform: [{translateX: x}]}, hidden && {display: 'none'}]}>
      <Aurora />
      {children}
    </Animated.View>
  );
}

/** Searchable list of everyone in the address book (used by "Add to existing" and "Add favourite"). */
function ContactPicker({visible, title, onClose, onPick}: {visible: boolean; title: string; onClose: () => void; onPick: (p: ContactPerson) => void}) {
  const {contacts} = useData();
  const [own, setOwn] = useState<ContactEntry[] | null>(null);
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const {height} = useWindowDimensions();

  // The call screen has no address book loaded: fetch it the first time the picker opens there.
  useEffect(() => {
    if (visible && contacts.length === 0 && own === null) Native.contacts().then(setOwn).catch(() => setOwn([]));
    if (!visible) setQuery('');
  }, [visible, contacts.length, own]);

  const people = useMemo(() => toPeople(contacts.length ? contacts : own ?? []), [contacts, own]);
  const list = useMemo(() => {
    const q = deferred.trim().toLowerCase();
    if (!q) return people;
    const digits = digitsOnly(q).replace(/\D/g, '');
    return people.filter(p => p.name.toLowerCase().includes(q) || (digits.length > 0 && p.numbers.some(n => digitsOnly(n).includes(digits))));
  }, [people, deferred]);

  return (
    <Sheet visible={visible} onClose={onClose} title={title} scroll={false}>
      <SearchField value={query} onChange={setQuery} placeholder="Search contacts" style={{marginHorizontal: 12}} />
      <FlatList {...SOFT_SCROLL}
        style={{height: height * 0.62}}
        data={list}
        keyExtractor={p => String(p.contactId)}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        renderItem={({item}) => (
          <Row
            onPress={() => onPick(item)}
            left={<Avatar name={item.name} uri={item.photoUri} size={40} />}
            title={item.name}
            subtitle={item.numbers[0] ? formatNumber(item.numbers[0]) : undefined}
          />
        )}
        ListFooterComponent={<View style={{height: 16}} />}
      />
    </Sheet>
  );
}
