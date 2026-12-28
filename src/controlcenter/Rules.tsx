import { useState } from 'react';

import { Choice } from '../components/help/choice';
import { useClosePage, useOpenPage } from '../components/help/nav';
import { Card, DIM, Footer, Heading, Row, SwitchRow, TINTS } from '../components/help/ui';
import { askToConfirm } from '../confirm';
import { TextInput } from '../design/systemFont';
import { useHistory } from './historyStore';
import { CATEGORY_NAMES, RULE_CATEGORIES, ruleHasAction, ruleHasCondition, type Rule } from './logic';
import { readSaved, writeSaved } from './native';
import { useSaved } from './useSaved';
import { Button, local } from './parts';

const ANY = ['', ...RULE_CATEGORIES] as const;
const ACTIONS = [
  ['important', 'Mark important'],
  ['pin', 'Pin'],
  ['archive', 'Archive'],
  ['alert', 'Alert me'],
] as const;
const NEW: Rule = { id: 0, name: '', on: true, packageName: '', appName: '', keyword: '', category: '', setCategory: '', important: false, pin: false, archive: false, alert: false };

const readRules = (): Rule[] => {
  const saved = readSaved('rules');
  return Array.isArray(saved) ? (saved as Rule[]) : [];
};
const useRules = () => useSaved('rules', readRules, (next) => writeSaved('rules', next));

/** Settings → … → Rules: what happens by itself to a saved notification. */
export function Rules() {
  const [rules] = useRules();
  const open = useOpenPage();
  return (
    <>
      <Card icons>
        <Row title="New rule" icon="add" tint={TINTS.green} onPress={() => open('rule', 0)} chevron />
      </Card>
      {rules.length > 0 && (
        <Card>
          {rules.map((r) => (
            <Row key={r.id} title={r.name} value={r.on ? 'On' : 'Off'} onPress={() => open('rule', r.id)} chevron />
          ))}
        </Card>
      )}
      <Footer>Rules change this app’s history and its own alerts only. Other apps’ notifications are never touched.</Footer>
    </>
  );
}

/** One rule: when it applies, and what it does. 0 is a new one. */
export function RulePage({ at }: { at: number }) {
  const [rules, store] = useRules();
  const { items } = useHistory();
  const close = useClosePage();
  const [draft, setDraft] = useState<Rule>(() => rules.find((r) => r.id === at) ?? NEW);
  const set = (patch: Partial<Rule>) => setDraft({ ...draft, ...patch });
  // The apps seen in history, plus the rule's own, which may since have been deleted from it.
  const names = new Map(items.map((a) => [a.packageName, a.appName]));
  if (draft.packageName) names.set(draft.packageName, draft.appName);
  const ready = ruleHasCondition(draft) && ruleHasAction(draft);
  const kind = (c: Rule['category'], none: string) => (c ? CATEGORY_NAMES[c] : none);
  return (
    <>
      <Heading>When</Heading>
      <Card>
        <Choice title="From" options={['', ...names.keys()]} value={draft.packageName} name={(p) => names.get(p) ?? 'Any app'} onChange={(p) => set({ packageName: p, appName: names.get(p) ?? '' })} />
        <Choice title="Kind" options={ANY} value={draft.category as (typeof ANY)[number]} name={(c) => kind(c, 'Any')} onChange={(category) => set({ category })} />
        <TextInput accessibilityLabel="Words" value={draft.keyword} onChangeText={(keyword) => set({ keyword })} placeholder="Has these words (optional)" placeholderTextColor={DIM} style={local.line} />
      </Card>
      <Heading>Then</Heading>
      <Card>
        {ACTIONS.map(([key, title]) => (
          <SwitchRow key={key} title={title} value={draft[key]} onValueChange={(on) => set({ [key]: on })} />
        ))}
        <Choice title="Change its kind" options={ANY} value={draft.setCategory as (typeof ANY)[number]} name={(c) => kind(c, 'No')} onChange={(setCategory) => set({ setCategory })} />
      </Card>
      <Heading>Name</Heading>
      <Card>
        <TextInput accessibilityLabel="Rule name" value={draft.name} onChangeText={(name) => set({ name })} placeholder="Name (optional)" placeholderTextColor={DIM} style={local.line} />
        {at > 0 && <SwitchRow title="Use this rule" value={draft.on} onValueChange={(on) => set({ on })} />}
      </Card>
      {!ready && <Footer>Choose at least one thing under “When” and one under “Then”.</Footer>}
      <Button
        title="Save"
        disabled={!ready}
        onPress={() => {
          const id = draft.id || rules.reduce((max, r) => Math.max(max, r.id), 0) + 1;
          const rule = { ...draft, id, name: draft.name.trim() || draft.keyword.trim() || draft.appName || (draft.category ? CATEGORY_NAMES[draft.category] : 'Rule') };
          store(draft.id ? rules.map((r) => (r.id === id ? rule : r)) : [...rules, rule]);
          close();
        }}
      />
      {at > 0 && (
        <Card>
          <Row
            title="Delete rule"
            danger
            onPress={() =>
              askToConfirm({
                title: 'Delete this rule?',
                body: draft.name,
                action: 'Delete',
                onYes: () => {
                  store(rules.filter((r) => r.id !== at));
                  close();
                },
              })
            }
          />
        </Card>
      )}
    </>
  );
}
