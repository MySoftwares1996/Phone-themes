import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LauncherKit, type Contact } from '../../modules/launcher-kit';
import { whenCalm } from '../design/calm';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { hasDialer, Native } from '../dialer/native';
import type { ContactAppAction } from '../dialer/logic/contactForm';
import { aboutPerson, lastCalls } from '../searchPeople';
import { noted } from '../support/errorLog';
import { useCall } from '../useCall';
import { avatarColors, initials } from '../widgets/people';
import { ensure } from '../widgets/useWidgetData';
import { found } from './searchLook';

const CALLS = 200;
const NOBODY: Contact[] = [];

/** The phone's contacts, read anew each time Search opens; `allowed` is undefined until Android has said. */
export function useContacts() {
  const [allowed, setAllowed] = useState<boolean>();
  const [people, setPeople] = useState(NOBODY);
  const [called, setCalled] = useState(() => new Map<string, number>());
  const load = useCallback(async (ask: boolean) => {
    try {
      const may = await ensure('contacts', ask);
      setAllowed(may);
      if (!may) return;
      setPeople((await LauncherKit?.getContactsAsync()) ?? NOBODY);
      // Only where the calls were allowed for something else already.
      if (await ensure('calls', false)) setCalled(lastCalls((await LauncherKit?.getRecentCallsAsync(CALLS)) ?? []));
    } catch (e) {
      noted('Search')(e);
    }
  }, []);
  // Once Search is up: its opening does not wait for the contacts.
  useEffect(() => whenCalm(() => void load(false)), [load]);
  return { allowed, people, called, allow: () => void load(true) };
}

/** A chat in WhatsApp, where that person has it: WhatsApp itself writes this into the contact. */
function useChat(contact: Contact) {
  const [chat, setChat] = useState<ContactAppAction | null>(null);
  const { id } = contact;
  useEffect(() => {
    if (!hasDialer) return;
    let gone = false;
    Native.contactApps(Number(id))
      .then((apps) => {
        const own = apps.find((a) => a.pkg === 'com.whatsapp') ?? apps.find((a) => a.pkg === 'com.whatsapp.w4b');
        if (!gone) setChat(own?.actions.find((a) => a.kind === 0) ?? null);
      })
      .catch(noted('Search'));
    return () => {
      gone = true;
    };
  }, [id]);
  return chat;
}

function Person({ person, about, first, onOpened }: { person: Contact; about: string; first: boolean; onOpened: () => void }) {
  const call = useCall(onOpened);
  const chat = useChat(person);
  const [from, to] = avatarColors(person.name);
  const write = () => {
    if (chat) Native.openContactAction(chat.id, chat.mime).then((ok) => ok && onOpened(), noted('Search'));
  };
  return (
    <View style={[found.row, !first && found.next]}>
      <LinearGradient colors={[from, to]} style={styles.face}>
        <Text maxFontSizeMultiplier={1} style={styles.letters}>{initials(person.name)}</Text>
      </LinearGradient>
      <View style={found.words}>
        <Text numberOfLines={1} style={found.name}>{person.name}</Text>
        <Text numberOfLines={1} style={found.about}>{about}</Text>
      </View>
      {chat && (
        <Pressable accessibilityRole="button" accessibilityLabel={`WhatsApp ${person.name}`} onPress={write} style={({ pressed }) => [styles.round, pressed && found.pressed]}>
          <Ionicons name="logo-whatsapp" size={21} color="#FFFFFF" />
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={`Call ${person.name}`} onPress={() => call(person.number, person.name)} style={({ pressed }) => [styles.round, styles.call, pressed && found.pressed]}>
        <Ionicons name="call" size={20} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

/** The people found, each to be called or written to from here. */
export function PeopleFound({ people, called, onOpened }: { people: Contact[]; called: Map<string, number>; onOpened: () => void }) {
  return (
    <View style={found.card}>
      <Text style={found.heading}>People</Text>
      {people.map((p, i) => (
        <Person key={p.id} person={p} about={aboutPerson(p, called)} first={i === 0} onOpened={onOpened} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  letters: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  call: { backgroundColor: '#23963F' },
});
