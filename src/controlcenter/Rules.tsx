import { useState } from 'react';
import { View } from 'react-native';

import { Chips } from '../components/help/homeScreen';
import { Card, Heading, Row } from '../components/help/ui';
import { Toggle } from '../components/Toggle';
import { useBackLayer } from '../backStack';
import { askToConfirm } from '../confirm';
import { Text, TextInput } from '../design/systemFont';
import { CATEGORIES, CATEGORY_NAMES, ruleHasAction, ruleHasCondition, type HistoryItem, type Rule } from './logic';
import { readSaved, writeSaved } from './native';
import { Button, local, Note } from './parts';

const ANY = ['', ...CATEGORIES] as const;
const ACTIONS = [
  ['important', 'Mark important'],
  ['pin', 'Pin'],
  ['archive', 'Archive'],
  ['alert', 'Alert me'],
] as const;
const NEW: Rule = { id: 0, name: '', on: true, packageName: '', appName: '', keyword: '', category: '', setCategory: '', important: false, pin: false, archive: false, alert: false };

export function Rules({ apps, onClose }: { apps: HistoryItem[]; onClose: () => void }) {
  const [rules, setRules] = useState<Rule[]>(() => {
    const saved = readSaved('rules');
    return Array.isArray(saved) ? (saved as Rule[]) : [];
  });
  const [draft, setDraft] = useState<Rule | null>(null);
  useBackLayer(!!draft, () => setDraft(null));
  const store = (next: Rule[]) => {
    writeSaved('rules', next);
    setRules(next);
  };

  if (draft) {
    // The apps seen in history, plus the rule's own, which may since have been deleted from it.
    const names = new Map(apps.map((a) => [a.packageName, a.appName]));
    if (draft.packageName) names.set(draft.packageName, draft.appName);
    const set = (patch: Partial<Rule>) => setDraft({ ...draft, ...patch });
    return (
      <>
        <TextInput accessibilityLabel="Rule name" value={draft.name} onChangeText={(name) => set({ name })} placeholder="Name" style={local.field} />
        <Heading>When</Heading>
        <Card>
          <View style={local.block}>
            <Text style={local.text}>From the app</Text>
            <Chips options={['', ...names.keys()]} value={draft.packageName} onChange={(p) => set({ packageName: p, appName: names.get(p) ?? '' })} label={(p) => (p ? names.get(p)! : 'Any app')} />
          </View>
          <View style={local.block}>
            <Text style={local.text}>Contains the words</Text>
            <TextInput accessibilityLabel="Words" value={draft.keyword} onChangeText={(keyword) => set({ keyword })} placeholder="Any words" style={local.field} />
          </View>
          <View style={local.block}>
            <Text style={local.text}>Of the kind</Text>
            <Chips options={ANY} value={draft.category} onChange={(category) => set({ category })} label={(c) => (c ? CATEGORY_NAMES[c] : 'Any')} />
          </View>
        </Card>
        <Heading>Then</Heading>
        <Card>
          {ACTIONS.map(([key, title]) => (
            <Row key={key} title={title} right={<Toggle label={title} value={draft[key]} onValueChange={(on) => set({ [key]: on })} />} />
          ))}
          <View style={local.block}>
            <Text style={local.text}>Move to the kind</Text>
            <Chips options={ANY} value={draft.setCategory} onChange={(setCategory) => set({ setCategory })} label={(c) => (c ? CATEGORY_NAMES[c] : 'Keep')} />
          </View>
        </Card>
        {!(ruleHasCondition(draft) && ruleHasAction(draft)) && <Note>Choose at least one thing under “When” and one under “Then”.</Note>}
        <Button
          title="Save"
          disabled={!(ruleHasCondition(draft) && ruleHasAction(draft))}
          onPress={() => {
            const id = draft.id || rules.reduce((max, r) => Math.max(max, r.id), 0) + 1;
            const rule = { ...draft, id, name: draft.name.trim() || draft.keyword.trim() || draft.appName || 'Rule' };
            store(draft.id ? rules.map((r) => (r.id === id ? rule : r)) : [...rules, rule]);
            setDraft(null);
          }}
        />
        {draft.id > 0 && (
          <Button
            title="Delete"
            quiet
            onPress={() => askToConfirm({ title: 'Delete this rule?', body: draft.name, action: 'Delete', onYes: () => { store(rules.filter((r) => r.id !== draft.id)); setDraft(null); } })}
          />
        )}
        <Button title="Cancel" quiet onPress={() => setDraft(null)} />
      </>
    );
  }

  return (
    <>
      <Note>Rules change this app’s history and its own alerts only. Other apps’ notifications are never touched.</Note>
      {rules.length > 0 && (
        <Card>
          {rules.map((r) => (
            <Row
              key={r.id}
              title={r.name}
              subtitle="Tap to change"
              onPress={() => setDraft(r)}
              right={<Toggle label={`Use ${r.name}`} value={r.on} onValueChange={(on) => store(rules.map((x) => (x.id === r.id ? { ...x, on } : x)))} />}
            />
          ))}
        </Card>
      )}
      <Button title="New rule" onPress={() => setDraft(NEW)} />
      <Button title="Back to history" quiet onPress={onClose} />
    </>
  );
}
