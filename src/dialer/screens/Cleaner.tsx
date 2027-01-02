import React, {useMemo, useState} from 'react';
import {ScrollView, View} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text} from '../../design/systemFont';
import {Avatar, Button, Cell, Confirm, Empty, Glass, Group} from '../components/ui';
import {useFoot, useTopRoom} from '../components/insets';
import {useContactUI} from '../contacts/ContactUI';
import {useData} from '../data';
import {DuplicateGroup, findDuplicates, unnamed} from '../logic/duplicates';
import {toPeople} from '../logic/contacts';
import {formatNumber} from '../logic/dial';
import {Native} from '../native';
import {P, ask} from '../permissions';
import {getPref, setPref} from '../prefs';
import {useTheme} from '../theme';
import {toast} from '../toast';

const DISMISSED = 'dup_dismissed';
/** Pairs drawn at a time. */
const MORE = 20;

function readDismissed(): Set<string> {
  try {
    const raw = getPref(DISMISSED);
    return new Set(typeof raw === 'string' ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

const REASONS = {number: 'Same phone number', name: 'Same name, different numbers', both: 'Same name and number'} as const;

/** Settings › Clean Up Contacts: finds people saved twice and links them into one (nothing is deleted). */
export function CleanerScreen() {
  const t = useTheme();
  const top = useTopRoom();
  const foot = useFoot();
  const {contacts, reload} = useData();
  const contactUI = useContactUI();
  const people = useMemo(() => toPeople(contacts), [contacts]);
  const [dismissed, setDismissed] = useState<Set<string>>(readDismissed);
  const [confirm, setConfirm] = useState<DuplicateGroup | null>(null);
  const [busy, setBusy] = useState(false);
  const groups = useMemo(() => findDuplicates(people, dismissed), [people, dismissed]);
  const [rows, setRows] = useState(MORE);
  const nameless = useMemo(() => unnamed(people), [people]);

  const merge = async (g: DuplicateGroup) => {
    setBusy(true);
    try {
      const allowed = (await Native.hasPermission(P.WRITE_CONTACTS)) || (await ask(P.WRITE_CONTACTS));
      if (!allowed) return toast('Allow contacts access to merge.');
      const ok = await Native.linkContacts(g.people.map(p => p.contactId));
      toast(ok ? `Merged ${g.people.length} contacts` : "Couldn't merge these contacts.");
      reload();
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  const dismiss = (g: DuplicateGroup) => {
    const next = new Set(dismissed);
    next.add(g.key);
    setDismissed(next);
    setPref(DISMISSED, JSON.stringify([...next]));
  };

  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={{paddingTop: 4 + top, paddingBottom: 40 + foot}}>
      {groups.length === 0 && nameless.length === 0 ? (
        <Empty icon="check" title="All Tidy" text="No duplicate contacts found." />
      ) : null}
      {groups.length > 0 ? (
        <Text style={{color: t.sub, fontSize: 15, marginHorizontal: 36, marginTop: 8, lineHeight: 20}}>
          {`${groups.length} possible ${groups.length === 1 ? 'duplicate' : 'duplicates'}. Merging links the contacts into one person. Nothing is deleted, and you can unlink them later in the Contacts app.`}
        </Text>
      ) : null}
      {groups.slice(0, rows).map((g, i) => (
        <React.Fragment key={g.key}>
        {g.likely !== (groups[i - 1]?.likely ?? !g.likely) || i === 0 ? (
          <Text style={{color: t.text, fontSize: 21, fontWeight: '700', letterSpacing: -0.3, marginHorizontal: 20, marginTop: 20}}>{g.likely ? 'Likely duplicates' : 'Maybe the same person'}</Text>
        ) : null}
        <Glass radius={26} style={{marginHorizontal: 16, marginTop: 12, paddingHorizontal: 20, paddingVertical: 16}}>
          <Text style={{color: t.sub, fontSize: 15, marginBottom: 6}}>{REASONS[g.reason]}</Text>
          {g.people.map(p => (
            <View key={p.contactId} style={{flexDirection: 'row', alignItems: 'center', paddingVertical: 6}}>
              <Avatar name={p.name} uri={p.photoUri} size={40} />
              <View style={{flex: 1, marginLeft: 12}}>
                <Text style={{color: t.text, fontSize: 17, fontWeight: '600'}} numberOfLines={1}>{p.name}</Text>
                <Text style={{color: t.sub, fontSize: 15}} numberOfLines={1}>{p.numbers.map(formatNumber).join(' · ')}</Text>
              </View>
            </View>
          ))}
          <View style={{flexDirection: 'row', gap: 10, marginTop: 10}}>
            <Button label="Merge" size="small" onPress={() => setConfirm(g)} />
            <Button label="Not a duplicate" kind="gray" size="small" onPress={() => dismiss(g)} />
          </View>
        </Glass>
        </React.Fragment>
      ))}
      {groups.length > rows ? <Button label="Show more" kind="gray" onPress={() => setRows(n => n + MORE)} style={{marginHorizontal: 16, marginTop: 14}} /> : null}
      {nameless.length > 0 ? (
        <Group header="Saved without a name" footer="These are saved with only a number. Open one to add a name.">
          {nameless.slice(0, 25).map(p => (
            <Cell key={p.contactId} title={formatNumber(p.numbers[0] ?? p.name)} chevron onPress={() => contactUI.openContact(p.contactId)} />
          ))}
        </Group>
      ) : null}
      <Confirm
        visible={confirm != null}
        title="Merge these contacts?"
        message={confirm ? `${confirm.people.map(p => p.name).join(', ')}${confirm.likely ? '' : '\n\nThey have different numbers, so they may be two different people.'}` : undefined}
        confirm={busy ? 'Merging…' : 'Merge'}
        confirmDisabled={busy}
        onConfirm={() => confirm && merge(confirm)}
        onCancel={() => !busy && setConfirm(null)}
      />
    </ScrollView>
  );
}
