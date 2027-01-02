import {useCallback, useEffect, useState} from 'react';
import {ScrollView} from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import {Text, TextInput} from '../../design/systemFont';
import {Button, Cell, Confirm, Empty, Group} from '../components/ui';
import {useFoot, useTopRoom} from '../components/insets';
import {BlockedEntry, Native} from '../native';
import {useNeedsDefault} from '../needsDefault';
import {cleanPasted, formatNumber} from '../logic/dial';
import {toast} from '../toast';
import {useTheme} from '../theme';

export function BlockedScreen() {
  const t = useTheme();
  const top = useTopRoom();
  const foot = useFoot();
  const needs = useNeedsDefault();
  const [list, setList] = useState<BlockedEntry[] | null>(null);
  const [can, setCan] = useState(true);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => {
    setCan(await Native.canBlock().catch(() => false));
    setList(await Native.blocked().catch(() => []));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    const n = draft.trim();
    setDraft('');
    if (!n) return;
    toast((await Native.block(n)) ? 'Number blocked' : "Couldn't block that number.");
    load();
  };

  return (
    <ScrollView {...SOFT_SCROLL} contentContainerStyle={{paddingTop: 4 + top, paddingBottom: 40 + foot}}>
      {!can ? (
        <Empty
          icon="block"
          title="Only for the default phone app"
          text="Make Dialer your default phone app to see and change blocked numbers."
          action={<Button label="Make Default" onPress={() => needs.run(load)} />}
        />
      ) : (
        <>
          <Group footer="Blocked numbers are shared with the system, so other phone apps see them too.">
            {(list ?? []).map(item => (
              <Cell
                key={item.id}
                title={formatNumber(item.number)}
                right={
                  <Button
                    kind="destructive"
                    size="small"
                    label="Unblock"
                    onPress={async () => {
                      toast((await Native.unblock(item.number)) ? 'Unblocked' : "Couldn't unblock");
                      load();
                    }}
                  />
                }
              />
            ))}
            <Cell title="Block a Number…" titleColor={t.primary} onPress={() => setAdding(true)} />
          </Group>
          {list && list.length === 0 ? <Text style={{color: t.sub, textAlign: 'center', marginTop: 8}}>No blocked numbers</Text> : null}
        </>
      )}
      <Confirm visible={adding} title="Block a number" confirm="Block" destructive confirmDisabled={!draft.trim()} onCancel={() => setAdding(false)} onConfirm={add}>
        <TextInput
          autoFocus
          value={draft}
          onChangeText={v => setDraft(cleanPasted(v))}
          keyboardType="phone-pad"
          placeholder="Phone number"
          placeholderTextColor={t.sub}
          style={{color: t.text, fontSize: 17, height: 46, backgroundColor: t.sheetCard, borderRadius: 23, paddingHorizontal: 18, paddingVertical: 0}}
        />
      </Confirm>
      {needs.dialog}
    </ScrollView>
  );
}
