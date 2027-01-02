import React, {useCallback, useEffect, useRef, useState} from 'react';
import { ActivityIndicator, KeyboardTypeOptions, ScrollView, StyleSheet, View } from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text, TextInput} from '../../design/systemFont';
import {ActionSheet, Avatar, Button, Cell, Confirm, Group, IconBtn, SheetAction, TOP_BAR, TopBar} from '../components/ui';
import {Icon, IconName} from '../components/Icon';
import {useData} from '../data';
import {Native, front, onBack} from '../native';
import {P, ask} from '../permissions';
import {toast} from '../toast';
import {useTheme} from '../theme';
import {sameNumber} from '../logic/dial';
import {
  Account, ContactForm, DEFAULT_TYPE, MultiItem, MultiKey, NameFields, TYPES, complete, displayNameOf, emptyForm, hasContent,
  normalizeEventDate, toSaveJson, typeName,
} from '../logic/contactForm';
import {useFoot, useTopInset} from '../components/insets';

const MULTI_UI: {key: MultiKey; add: string; placeholder: string; keyboard?: KeyboardTypeOptions; multiline?: boolean}[] = [
  {key: 'phones', add: 'add phone', placeholder: 'Phone', keyboard: 'phone-pad'},
  {key: 'emails', add: 'add email', placeholder: 'Email', keyboard: 'email-address'},
  {key: 'addresses', add: 'add address', placeholder: 'Address', multiline: true},
  {key: 'websites', add: 'add website', placeholder: 'Website', keyboard: 'url'},
  {key: 'events', add: 'add date', placeholder: 'DD/MM/YYYY', keyboard: 'numbers-and-punctuation'},
  {key: 'relations', add: 'add related name', placeholder: 'Name'},
];

async function canWrite(): Promise<boolean> {
  return (await Native.hasPermission(P.WRITE_CONTACTS)) || (await ask(P.WRITE_CONTACTS));
}

/** The app's own contact editor (new or existing). Nothing is handed off to another Contacts app. */
export function ContactEditor({
  contactId, number, onCancel, onSaved, onDeleted,
}: {
  contactId: number | null; number?: string; onCancel: () => void; onSaved: (contactId: number) => void; onDeleted: () => void;
}) {
  const t = useTheme();
  const {reload} = useData();
  const isNew = contactId == null;
  const nextId = useRef(-2);
  const top = useTopInset();
  const foot = useFoot();
  const [original, setOriginal] = useState<ContactForm | null>(null);
  const [form, setForm] = useState<ContactForm | null>(isNew ? complete(emptyForm(number)) : null);
  const [dirty, setDirty] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [photo, setPhoto] = useState<{path: string | null; remove: boolean}>({path: null, remove: false});
  const [ringChanged, setRingChanged] = useState(false);
  const [moreName, setMoreName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [labelFor, setLabelFor] = useState<{key: MultiKey; id: number} | null>(null);
  const [custom, setCustom] = useState<{key: MultiKey; id: number; text: string} | null>(null);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (isNew) {
        const list = await Native.contactAccounts().catch(() => [] as Account[]);
        if (!alive) return;
        setAccounts(list);
        setForm(f => (f && !f.account ? {...f, account: list[0] ?? null} : f));
        return;
      }
      const granted = (await Native.hasPermission(P.READ_CONTACTS)) || (await ask(P.READ_CONTACTS));
      const v = granted ? await Native.contactFull(contactId).catch(() => null) : null;
      if (!alive) return;
      if (!v) {
        toast(granted ? 'This contact no longer exists.' : 'Allow contacts access to edit contacts.');
        onCancel();
        return;
      }
      const f = complete(v);
      if (number && !f.phones.some(p => sameNumber(p.value, number))) {
        f.phones = [...f.phones, {id: nextId.current--, value: number, type: DEFAULT_TYPE.phones, label: null}];
        setDirty(true);
      }
      const n = f.name!;
      if ([n.prefix, n.middle, n.suffix, n.phoneticGiven, n.phoneticMiddle, n.phoneticFamily, f.nickname?.value ?? ''].some(s => s.trim())) setMoreName(true);
      setOriginal(v);
      setForm(f);
    })();
    return () => {
      alive = false;
    };
    // load once per contact
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactId]);

  const edit = useCallback((fn: (f: ContactForm) => ContactForm) => {
    setDirty(true);
    setForm(f => (f ? fn(f) : f));
  }, []);
  const setName = (k: keyof NameFields, v: string) => edit(f => ({...f, name: {...f.name!, [k]: v}}));
  const setMulti = (key: MultiKey, id: number, patch: Partial<MultiItem>) =>
    edit(f => ({...f, [key]: f[key].map(i => (i.id === id ? {...i, ...patch} : i))}));
  const addMulti = (key: MultiKey) =>
    edit(f => ({...f, [key]: [...f[key], {id: nextId.current--, value: '', type: DEFAULT_TYPE[key], label: null}]}));
  const removeMulti = (key: MultiKey, id: number) => edit(f => ({...f, [key]: f[key].filter(i => i.id !== id)}));

  const changed = dirty || photo.path !== null || photo.remove || ringChanged;
  const canSave = !!form && hasContent(form) && (isNew || changed) && !busy;

  const cancel = useCallback(() => {
    if (changed) setDiscard(true);
    else onCancel();
  }, [changed, onCancel]);
  // Opened from the call-ended page, the editor is on the call screen: Back must ask before discarding there too.
  const [home] = useState(() => front() ?? 'dialer');
  useEffect(() => {
    const sub = onBack(home, () => {
      cancel();
      return true;
    });
    return () => sub.remove();
  }, [cancel, home]);

  // `busy` arrives only after the permission is answered: a second tap before then saved the contact twice.
  const saving = useRef(false);
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      await saveOnce();
    } finally {
      saving.current = false;
    }
  };
  const saveOnce = async () => {
    if (!form) return;
    const events = form.events.map(e => ({...e, value: e.value.trim() ? normalizeEventDate(e.value) ?? '\u0000' : ''}));
    const bad = events.findIndex(e => e.value === '\u0000');
    if (bad >= 0) {
      setError(`Use a date like 21/05/1990 (or 21/05 without a year) for "${typeName('events', form.events[bad].type, form.events[bad].label)}".`);
      return;
    }
    if (!(await canWrite())) {
      toast('Allow contacts access to save contacts.');
      return;
    }
    setBusy(true);
    try {
      const json = toSaveJson(original, {...form, events}, {newPhoto: photo.path, removePhoto: photo.remove && !photo.path, ringtoneChanged: ringChanged});
      const r = await Native.saveContact(json);
      reload();
      toast(r.photoFailed ? "Saved, but the photo couldn't be set." : isNew ? 'Contact saved' : 'Changes saved');
      onSaved(r.contactId);
    } catch (e) {
      setError(`Couldn't save the contact. ${e instanceof Error ? e.message : ''}`.trim());
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    if (contactId == null) return;
    if (!(await canWrite())) return toast('Allow contacts access to delete contacts.');
    const ok = await Native.deleteContact(contactId).catch(() => false);
    toast(ok ? 'Contact deleted' : "Couldn't delete the contact.");
    if (ok) {
      reload();
      onDeleted();
    }
  };

  const pickPhoto = async () => {
    const path = await Native.pickPhoto().catch(() => null);
    if (path) setPhoto({path, remove: false});
  };
  const pickRingtone = async () => {
    if (!form) return;
    const r = await Native.pickRingtone(form.ringtone).catch(() => null);
    if (!r) return;
    setRingChanged(true);
    setForm(f => (f ? {...f, ringtone: r.uri, ringtoneTitle: r.uri ? r.title : null} : f));
  };

  const shownPhoto = photo.path ?? (photo.remove ? null : form?.photoUri ?? null);
  const name = form ? displayNameOf(form.name) : '';
  const labelItem = labelFor && form ? form[labelFor.key].find(i => i.id === labelFor.id) : undefined;

  return (
    <View style={{flex: 1, backgroundColor: t.grouped}}>
      {!form ? (
        <ActivityIndicator color={t.primary} style={{marginTop: top + TOP_BAR + 80}} />
      ) : (
        <ScrollView {...SOFT_SCROLL} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingTop: top + TOP_BAR, paddingBottom: 50 + foot}}>
          <View style={{alignItems: 'center', paddingVertical: 12}}>
            <Pressable onPress={() => setPhotoMenu(true)} accessibilityRole="button" accessibilityLabel="Change photo">
              <Avatar name={name || null} uri={shownPhoto} size={132} contactId={photo.path || photo.remove ? null : contactId} />
            </Pressable>
            <Button kind="glass" size="small" label={shownPhoto ? 'Edit Photo' : 'Add Photo'} onPress={() => setPhotoMenu(true)} style={{marginTop: 14}} />
          </View>

          <Group>
            {moreName ? <Field value={form.name!.prefix} onChange={v => setName('prefix', v)} placeholder="Prefix" /> : null}
            <Field value={form.name!.given} onChange={v => setName('given', v)} placeholder="First name" autoCapitalize="words" />
            {moreName ? <Field value={form.name!.middle} onChange={v => setName('middle', v)} placeholder="Middle name" autoCapitalize="words" /> : null}
            <Field value={form.name!.family} onChange={v => setName('family', v)} placeholder="Last name" autoCapitalize="words" />
            {moreName ? <Field value={form.name!.suffix} onChange={v => setName('suffix', v)} placeholder="Suffix" /> : null}
            {moreName ? <Field value={form.name!.phoneticGiven} onChange={v => setName('phoneticGiven', v)} placeholder="Phonetic first name" /> : null}
            {moreName ? <Field value={form.name!.phoneticMiddle} onChange={v => setName('phoneticMiddle', v)} placeholder="Phonetic middle name" /> : null}
            {moreName ? <Field value={form.name!.phoneticFamily} onChange={v => setName('phoneticFamily', v)} placeholder="Phonetic last name" /> : null}
            {moreName ? (
              <Field value={form.nickname!.value} onChange={v => edit(f => ({...f, nickname: {...f.nickname!, value: v}}))} placeholder="Nickname" autoCapitalize="words" />
            ) : null}
            <Pressable onPress={() => setMoreName(m => !m)} accessibilityRole="button" style={{minHeight: 50, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center'}}>
              <Text style={{flex: 1, color: t.primary, fontSize: 16}}>{moreName ? 'Fewer name fields' : 'More name fields'}</Text>
              <Icon name={moreName ? 'chevronUp' : 'chevronDown'} size={18} color={t.primary} />
            </Pressable>
          </Group>

          <Group>
            <Field value={form.org!.company} onChange={v => edit(f => ({...f, org: {...f.org!, company: v}}))} placeholder="Company" autoCapitalize="words" />
            <Field value={form.org!.title} onChange={v => edit(f => ({...f, org: {...f.org!, title: v}}))} placeholder="Job title" autoCapitalize="words" />
          </Group>

          {MULTI_UI.map(m => (
            <Group key={m.key}>
              {form[m.key].map(item => (
                <MultiRow
                  key={item.id}
                  item={item}
                  label={typeName(m.key, item.type, item.label)}
                  placeholder={m.placeholder}
                  keyboard={m.keyboard}
                  multiline={m.multiline}
                  onChange={v => setMulti(m.key, item.id, {value: v})}
                  onLabel={() => setLabelFor({key: m.key, id: item.id})}
                  onRemove={() => removeMulti(m.key, item.id)}
                />
              ))}
              <Pressable onPress={() => addMulti(m.key)} accessibilityRole="button" accessibilityLabel={m.add} style={{minHeight: 54, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center'}}>
                <View style={{width: 22, height: 22, borderRadius: 11, backgroundColor: t.green, alignItems: 'center', justifyContent: 'center'}}>
                  <Icon name="plus" size={15} color="#fff" strokeWidth={3} />
                </View>
                <Text style={{color: t.text, fontSize: 17, marginLeft: 14}}>{m.add}</Text>
              </Pressable>
            </Group>
          ))}

          <Group>
            <Cell title="Ringtone" value={form.ringtone ? form.ringtoneTitle ?? 'Custom' : 'Default'} chevron onPress={pickRingtone} />
          </Group>

          <Group>
            <Field value={form.note!.value} onChange={v => edit(f => ({...f, note: {...f.note!, value: v}}))} placeholder="Notes" multiline />
          </Group>

          {isNew ? (
            <Group>
              <Cell title="Save To" value={form.account ? form.account.label : 'Phone'} subtitle={form.account?.name ?? undefined} chevron onPress={() => setAccountMenu(true)} />
            </Group>
          ) : null}

          {!isNew && form.sources.length > 0 ? (
            <Group header="Saved In">
              {form.sources.map((s, i) => (
                <Cell key={`${s.label}${s.name}${i}`} title={s.label} subtitle={s.name || undefined} value={s.readOnly ? 'Read only' : `${s.count} ${s.count === 1 ? 'copy' : 'copies'}`} />
              ))}
            </Group>
          ) : null}

          {!isNew ? <Group><Cell title="Delete Contact" destructive center onPress={() => setConfirmDelete(true)} /></Group> : null}
        </ScrollView>
      )}
      <TopBar
        room={top}
        color={t.grouped}
        title={isNew ? 'New Contact' : 'Edit Contact'}
        left={<IconBtn glass icon="close" label="Cancel" onPress={cancel} />}
        right={busy ? <ActivityIndicator color={t.primary} style={{width: 44}} /> : <IconBtn filled icon="check" label="Done" disabled={!canSave} onPress={save} />}
      />

      <ActionSheet
        visible={photoMenu}
        onClose={() => setPhotoMenu(false)}
        actions={[
          {label: shownPhoto ? 'Choose New Photo' : 'Choose Photo', icon: 'camera', onPress: pickPhoto},
          ...(shownPhoto ? [{label: 'Remove Photo', icon: 'trashFill' as IconName, destructive: true, onPress: () => setPhoto({path: null, remove: true})}] : []),
        ]}
      />
      <ActionSheet
        visible={labelFor !== null}
        onClose={() => setLabelFor(null)}
        title="Label"
        actions={
          labelFor && labelItem
            ? [
                ...TYPES[labelFor.key].map<SheetAction>(([type, label]) => ({
                  label,
                  checked: labelItem.type === type,
                  onPress: () => setMulti(labelFor.key, labelFor.id, {type, label: null}),
                })),
                {label: labelItem.type === 0 && labelItem.label ? `Custom: ${labelItem.label}` : 'Custom label…', checked: labelItem.type === 0, onPress: () => setCustom({key: labelFor.key, id: labelFor.id, text: labelItem.label ?? ''})},
              ]
            : []
        }
      />
      <Confirm
        visible={custom !== null}
        title="Custom label"
        confirm="Done"
        confirmDisabled={!custom?.text.trim()}
        onCancel={() => setCustom(null)}
        onConfirm={() => custom && setMulti(custom.key, custom.id, {type: 0, label: custom.text.trim()})}>
        <TextInput
          autoFocus
          value={custom?.text ?? ''}
          onChangeText={text => setCustom(c => (c ? {...c, text} : c))}
          placeholder="e.g. Office line"
          placeholderTextColor={t.sub}
          style={{color: t.text, fontSize: 17, height: 46, backgroundColor: t.sheetCard, borderRadius: 23, paddingHorizontal: 18, paddingVertical: 0}}
        />
      </Confirm>
      <ActionSheet
        visible={accountMenu}
        onClose={() => setAccountMenu(false)}
        title="Save new contacts to"
        actions={(accounts.length ? accounts : [{type: null, name: null, label: 'Phone'}]).map(a => ({
          label: a.label + (a.name ? ` · ${a.name}` : ''),
          checked: form?.account?.type === a.type && form?.account?.name === a.name,
          onPress: () => setForm(f => (f ? {...f, account: a} : f)),
        }))}
      />
      <ActionSheet
        visible={discard}
        onClose={() => setDiscard(false)}
        message="Are you sure you want to discard your changes?"
        actions={[{label: 'Discard Changes', destructive: true, onPress: onCancel}]}
        cancel="Keep Editing"
      />
      <Confirm
        visible={confirmDelete}
        title="Delete contact?"
        message={`${name || 'This contact'} will be removed from this phone${form && form.sources.some(s => s.label === 'Google') ? ' and your Google account' : ''}.`}
        confirm="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      />
      <Confirm visible={error !== null} title="Can't save yet" message={error ?? ''} cancel="OK" onCancel={() => setError(null)} />
    </View>
  );
}

function Field({
  value, onChange, placeholder, keyboard, multiline, autoCapitalize = 'sentences',
}: {
  value: string; onChange: (v: string) => void; placeholder: string; keyboard?: KeyboardTypeOptions; multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words';
}) {
  const t = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={t.faint}
      accessibilityLabel={placeholder}
      keyboardType={keyboard}
      multiline={multiline}
      autoCapitalize={keyboard === 'email-address' || keyboard === 'url' ? 'none' : autoCapitalize}
      style={{color: t.text, fontSize: 17, minHeight: 54, paddingHorizontal: 20, paddingVertical: multiline ? 14 : 0, textAlignVertical: multiline ? 'top' : 'center'}}
    />
  );
}

function MultiRow({
  item, label, placeholder, keyboard, multiline, onChange, onLabel, onRemove,
}: {
  item: MultiItem; label: string; placeholder: string; keyboard?: KeyboardTypeOptions; multiline?: boolean;
  onChange: (v: string) => void; onLabel: () => void; onRemove: () => void;
}) {
  const t = useTheme();
  return (
    <View style={{flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', minHeight: 54, paddingLeft: 20, paddingRight: 14}}>
      <Pressable onPress={onRemove} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${label}`} style={{paddingVertical: 16, paddingRight: 12}}>
        <View style={{width: 22, height: 22, borderRadius: 11, backgroundColor: t.red, alignItems: 'center', justifyContent: 'center'}}>
          <Icon name="minus" size={15} color="#fff" strokeWidth={3} />
        </View>
      </Pressable>
      <Pressable onPress={onLabel} accessibilityRole="button" accessibilityLabel={`Label: ${label}`} style={{flexDirection: 'row', alignItems: 'center', width: 96, paddingVertical: 16}}>
        <Text style={{color: t.primary, fontSize: 16, flexShrink: 1}} numberOfLines={1}>{label}</Text>
        <View style={{marginLeft: 2}}><Icon name="chevron" size={12} color={t.faint} strokeWidth={3} /></View>
      </Pressable>
      <View style={{width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: 12, backgroundColor: t.line, marginRight: 10}} />
      <TextInput
        value={item.value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.faint}
        accessibilityLabel={`${label} ${placeholder}`}
        keyboardType={keyboard}
        multiline={multiline}
        autoCapitalize={keyboard === 'email-address' || keyboard === 'url' ? 'none' : 'sentences'}
        style={{flex: 1, color: t.text, fontSize: 17, minHeight: 54, paddingVertical: multiline ? 15 : 0, textAlignVertical: multiline ? 'top' : 'center'}}
      />
    </View>
  );
}
