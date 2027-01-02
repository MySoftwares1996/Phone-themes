import {useCallback, useEffect, useState} from 'react';
import {View} from 'react-native';
import {Text} from '../../design/systemFont';
import {ActionSheet, Cell, Confirm, Group, Segmented} from '../components/ui';
import {Icon} from '../components/Icon';
import {useData} from '../data';
import {Native, RecordingFile, quiet} from '../native';
import {usePrefs} from '../prefs';
import {formatNumber} from '../logic/dial';
import {formatBytes, formatDateTime} from '../logic/format';
import {parseRecording} from '../logic/recordings';
import {useTheme} from '../theme';
import {toast} from '../toast';

const RETENTION: [string, number][] = [['Forever', 0], ['30 days', 30], ['90 days', 90], ['1 year', 365]];

/** Rows drawn at a time. */
const MORE = 50;

/** Who a recording is with: the contact's name when the file is named after a number we know. */
function useTitle() {
  const {index} = useData();
  return (file: string) => {
    const {label} = parseRecording(file);
    if (label.replace(/\D/g, '').length >= 7) return index.find(label)?.name ?? formatNumber(label);
    return label || 'Call recording';
  };
}

export function RecordingsCard() {
  const t = useTheme();
  const {get, set} = usePrefs();
  const title = useTitle();
  const [files, setFiles] = useState<RecordingFile[]>([]);
  const [menu, setMenu] = useState<RecordingFile | null>(null);
  const [del, setDel] = useState<RecordingFile | null>(null);
  const load = useCallback(() => Native.recordings().then(setFiles).catch(quiet), []);
  useEffect(() => {
    load();
  }, [load]);
  // Shortening the time deletes the older ones at once: asked first, when there are any.
  const [shorter, setShorter] = useState<{days: number; old: number} | null>(null);
  const keepFor = (days: number) => {
    set('retention_days', days);
    Native.purgeRecordings().then(load).catch(quiet);
  };
  const [rows, setRows] = useState(MORE);
  const total = files.reduce((a, f) => a + f.size, 0);
  const keep = Math.max(0, RETENTION.findIndex(([, d]) => d === get('retention_days')));

  return (
    <View>
      <Group header="Delete recordings after">
        <View style={{padding: 12}}>
          <Segmented
            options={RETENTION.map(([l]) => l)}
            selected={keep}
            onSelect={i => {
              const days = RETENTION[i][1];
              const old = days ? files.filter(f => Date.now() - f.modified > days * 86_400_000).length : 0;
              if (old) setShorter({days, old});
              else keepFor(days);
            }}
          />
        </View>
      </Group>
      <Group header={`${files.length} recording${files.length === 1 ? '' : 's'} · ${formatBytes(total)}`} footer={files.length === 0 ? 'Recordings you make during calls appear here.' : 'Tap to play. Press and hold to share or delete.'}>
        {files.slice(0, rows).map(f => {
          const {date} = parseRecording(f.name);
          return (
            <Cell
              key={f.name}
              left={
                <View style={{width: 38, height: 38, borderRadius: 19, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center', marginRight: 14}}>
                  <Icon name="play" size={17} color={t.primary} />
                </View>
              }
              title={title(f.name)}
              subtitle={`${formatDateTime(date ?? f.modified)} · ${formatBytes(f.size)}`}
              onPress={() => Native.openRecording(f.name, false)}
              onLongPress={() => setMenu(f)}
            />
          );
        })}
        {files.length > rows ? <Cell title={`Show ${Math.min(MORE, files.length - rows)} more`} titleColor={t.primary} onPress={() => setRows(n => n + MORE)} /> : null}
      </Group>
      <Confirm
        visible={shorter !== null}
        title={shorter ? `Delete ${shorter.old} older ${shorter.old === 1 ? 'recording' : 'recordings'} now?` : ''}
        message="They are past the time you chose. This cannot be undone."
        confirm="Delete"
        destructive
        onCancel={() => setShorter(null)}
        onConfirm={() => shorter && keepFor(shorter.days)}
      />
      <ActionSheet
        visible={menu !== null}
        onClose={() => setMenu(null)}
        title={menu ? title(menu.name) : undefined}
        actions={
          menu
            ? [
                {label: 'Play', icon: 'play', onPress: () => Native.openRecording(menu.name, false)},
                {label: 'Share', icon: 'share', onPress: () => Native.openRecording(menu.name, true)},
                {label: 'Delete', icon: 'trashFill', destructive: true, onPress: () => setDel(menu)},
              ]
            : []
        }
      />
      <Confirm
        visible={del !== null}
        title="Delete recording?"
        message={del ? title(del.name) : ''}
        confirm="Delete"
        destructive
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (del) await Native.deleteRecording(del.name).catch(() => toast("Couldn't delete that recording."));
          load();
        }}
      />
      {files.length === 0 ? <Text style={{height: 1}} /> : null}
    </View>
  );
}
