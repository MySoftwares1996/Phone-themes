import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text, TextInput } from '../../design/systemFont';
import {
  WEIGHT_KEY,
  fromDisplay,
  formatWeight,
  noteKey,
  toDisplay,
  useStored,
  usesPounds,
  withEntry,
  type WeightEntry,
} from '../personalData';
import { askToConfirm } from '../../confirm';
import { ui } from '../../design/controls';
import { ink } from '../../pixel/md';
import { Beside, BOLD_LINE, fitsIn, grown, LINE, LOW, MUTED, NARROW, padOf, roomOf, TEXT, type WidgetProps, scaleOf, Shell, Cap, EditorModal, NOTE_ACCENT, styles, easy } from './shared';

const CHECK = /^\s*(?:[-*]\s*)?(?:\[( |x|X)?\]|(☐|☑|✓))\s?(.*)$/;

type NoteLine = { text: string; check: null | boolean; index: number };

/** A note's lines; "[ ] milk" and "[x] bread" (or ☐ ☑) become checkboxes. */
export function parseNote(note: string): NoteLine[] {
  return note.split('\n').map((line, index) => {
    const m = CHECK.exec(line);
    if (!m) return { text: line, check: null, index };
    const done = m[1] === 'x' || m[1] === 'X' || m[2] === '☑' || m[2] === '✓';
    return { text: m[3], check: done, index };
  });
}

function toggleLine(note: string, index: number) {
  const lines = note.split('\n');
  const m = CHECK.exec(lines[index] ?? '');
  if (!m) return note;
  const done = m[1] === 'x' || m[1] === 'X' || m[2] === '☑' || m[2] === '✓';
  lines[index] = `${done ? '[ ]' : '[x]'} ${m[3]}`;
  return lines.join('\n');
}

export function NotesWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const [note, setNote] = useStored<string>(noteKey(widget.id), '');
  const [open, setOpen] = useState(false);
  const s = scaleOf(widget.size === 'large' ? 160 : height);
  // As many lines as there is room for. A low note leaves its own name out for one line more.
  const low = height < LOW;
  const lineH = Math.max(16, 17 * s);
  const room = (low ? roomOf(width, height) : height - padOf(width) * 2 - (15 * s + 6)) / grown();
  const maxLines = Math.max(1, Math.min(widget.size === 'large' ? 13 : 4, Math.floor((room + 1) / (lineH + 1))));
  const lines = parseNote(note).filter((l) => l.text.trim() || l.check != null);
  // The first plain line is the title when more follows it.
  const title = lines.length > 1 && lines[0].check == null ? lines[0] : null;
  const body = (title ? lines.slice(1) : lines).slice(0, maxLines - (title ? 1 : 0));
  // On the lowest there is room for one line: the thing to do.
  const named = low ? !note.trim() && room >= BOLD_LINE + LINE : true;
  return (
    <>
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={() => setOpen(true)}
        label="Notes"
        editing={editing}
        style={low && styles.lowColumn}
      >
        {named && <Cap text="Notes" color={NOTE_ACCENT} s={s} />}
        {!note.trim() ? (
          <Text numberOfLines={low ? 1 : 2} style={[styles.noteText, low && styles.noteLow, { color: MUTED, fontSize: easy(13 * s) }]}>
            {!low || fitsIn('Tap to write a note', width - padOf(width) * 2) ? 'Tap to write a note' : fitsIn('Add note', width - padOf(width) * 2) ? 'Add note' : 'Write'}
          </Text>
        ) : (
          <View style={[styles.noteBody, low && styles.noteLow]}>
            {title && (
              <Text numberOfLines={1} style={[styles.noteTitle, { fontSize: easy(13.5 * s), lineHeight: Math.max(17, 17 * s) }]}>
                {title.text}
              </Text>
            )}
            {body.map((l) =>
              l.check == null ? (
                <Text key={l.index} numberOfLines={1} style={[styles.noteLine, { fontSize: easy(12.5 * s), lineHeight: lineH }]}>
                  {l.text}
                </Text>
              ) : (
                <Pressable
                  key={l.index}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: l.check }}
                  accessibilityLabel={l.text}
                  disabled={editing}
                  hitSlop={8}
                  onPress={() => setNote(toggleLine(note, l.index))}
                  onLongPress={onHold}
                  style={styles.rowCenterTight}
                >
                  <Ionicons name={l.check ? 'checkbox' : 'square-outline'} size={14 * s} color={l.check ? NOTE_ACCENT : TEXT} />
                  <Text
                    numberOfLines={1}
                    style={[styles.noteLine, styles.flex, l.check && styles.noteDone, { fontSize: easy(12.5 * s), lineHeight: lineH }]}
                  >
                    {l.text}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        )}
      </Shell>
      <EditorModal visible={open} title="Notes" onClose={() => setOpen(false)}>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          autoFocus
          placeholder={'Write a note or a list…\nStart a line with [ ] for a checkbox.'}
          placeholderTextColor={ink.muted}
          style={[ui.field, styles.noteInput]}
          textAlignVertical="top"
          accessibilityLabel="Note"
        />
      </EditorModal>
    </>
  );
}

// ---------- Weight ----------

/** A trend line from rotated thin bars, one per step (no SVG here). */
function TrendLine({ values, width, height, color }: { values: number[]; width: number; height: number; color: string }) {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const thick = 2.5;
  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * (width - thick) + thick / 2,
    // Higher weight sits higher; a flat log draws a line through the middle.
    y: high === low ? height / 2 : thick / 2 + (1 - (v - low) / (high - low)) * (height - thick),
  }));
  return (
    <View pointerEvents="none" style={{ width, height }}>
      {pts.slice(1).map((b, i) => {
        const a = pts[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: (a.x + b.x) / 2 - len / 2 - thick / 2,
              top: (a.y + b.y) / 2 - thick / 2,
              width: len + thick,
              height: thick,
              borderRadius: thick,
              backgroundColor: color,
              transform: [{ rotate: `${angle}deg` }],
            }}
          />
        );
      })}
      <View
        style={{
          position: 'absolute',
          width: 7,
          height: 7,
          borderRadius: 4,
          backgroundColor: color,
          left: pts[pts.length - 1].x - 3.5,
          top: pts[pts.length - 1].y - 3.5,
        }}
      />
    </View>
  );
}

const DAY_MS = 86_400_000;

const dayTime = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getTime();
};

export function WeightWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const [log, setLog] = useStored<WeightEntry[]>(WEIGHT_KEY, []);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const pounds = usesPounds();
  const unit = pounds ? 'lb' : 'kg';
  const s = scaleOf(height);
  const medium = widget.size === 'medium';
  const last = log[log.length - 1];
  // The change this week: against the earliest entry of the 7 days before the latest one.
  const weekBase = last ? log.find((e) => dayTime(last.day) - dayTime(e.day) <= 7 * DAY_MS) : undefined;
  const base = weekBase && weekBase !== last ? weekBase : log[log.length - 2];
  const sinceWeek = !!weekBase && weekBase !== last;
  const delta = last && base ? toDisplay(last.kg, pounds) - toDisplay(base.kg, pounds) : null;
  const recent = log.slice(-7);
  const pad = padOf(width);
  // A low one shows the number and the change; the line of the last days has no room.
  const low = height < LOW;
  const narrow = width < NARROW;
  const room = low ? roomOf(width, height) : height - pad * 2;
  const line = medium ? (width - pad * 2) * (width < 230 ? 0.36 : 0.45) : width - pad * 2;
  const drawn = recent.length > 1 && (medium || !low);
  /** The room for the words beside the line of the last days. */
  const across = width - pad * 2 - (medium && drawn ? line + 14 : 0);
  const moved = delta != null && Math.abs(delta) >= 0.05 ? `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}` : '';
  const change = `${moved} ${sinceWeek ? 'this week' : 'since last'}`;
  const under = !moved ? (fitsIn('Tap to update', across) ? 'Tap to update' : '') : fitsIn(change, across) ? change : fitsIn(`${moved} ${unit}`, across) ? `${moved} ${unit}` : moved;
  const number = Math.min(30 * s, (room / grown() - (low ? 0 : BOLD_LINE) - LINE) / 1.19);

  const openEditor = () => {
    setDraft(last ? formatWeight(last.kg, pounds) : '');
    setOpen(true);
  };
  const value = parseFloat(draft.replace(',', '.'));
  const valid = Number.isFinite(value) && value > 0 && fromDisplay(value, pounds) < 700;
  const save = () => {
    if (!valid) return;
    setLog(withEntry(log, fromDisplay(value, pounds)));
    setOpen(false);
  };

  return (
    <>
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={openEditor}
        label={last ? `Weight ${formatWeight(last.kg, pounds)} ${unit}` : 'Weight tracker'}
        editing={editing}
        style={!last && low ? [styles.low, narrow && styles.centerBoth] : medium ? styles.rowCenter : low ? styles.lowColumn : styles.between}
      >
        {!last && low ? (
          narrow ? (
            <Ionicons name="barbell" size={28} color="#FF9F0A" />
          ) : (
            <Beside sign={<Ionicons name="barbell" size={28} color="#FF9F0A" />} title="Weight" text={fitsIn('Tap to log your weight', across - 38) ? 'Tap to log your weight' : 'Tap to log'} room={room} />
          )
        ) : (
          <View style={medium ? styles.flex : undefined}>
            {!low && <Cap text="Weight" color="#FF9F0A" s={s} icon="barbell" />}
            {last ? (
              <>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.bigNumber, styles.bold, narrow && styles.mid, { fontSize: number, marginTop: low ? 0 : 2, letterSpacing: -0.5 }]}>
                  {formatWeight(last.kg, pounds)}
                  {!narrow && <Text style={[styles.muted, { fontSize: easy(13 * s), fontWeight: '400' }]}> {unit}</Text>}
                </Text>
                {!!(under || narrow) && (
                  <Text numberOfLines={1} style={[narrow && styles.mid, { fontSize: easy(12 * s), color: !moved ? MUTED : moved.startsWith('▲') ? '#FF9F0A' : '#30D158' }]}>
                    {narrow && !moved ? unit : under}
                  </Text>
                )}
              </>
            ) : (
              <Text numberOfLines={2} style={[styles.muted, { fontSize: easy(13 * s), marginTop: 8 }]}>Tap to log your weight</Text>
            )}
          </View>
        )}
        {drawn && (
          <TrendLine values={recent.map((e) => e.kg)} width={line} height={Math.min((medium ? 54 : 28) * s, medium && !low ? height - pad * 2 : medium ? height - 24 : room - BOLD_LINE - number * 1.19 - LINE - 8)} color="#FF9F0A" />
        )}
      </Shell>
      <EditorModal visible={open} title="Weight" onClose={() => setOpen(false)}>
        <View style={styles.weightRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            keyboardType="decimal-pad"
            autoFocus
            selectTextOnFocus
            placeholder="0.0"
            placeholderTextColor={ink.muted}
            style={[ui.field, styles.weightInput]}
            accessibilityLabel={`Weight in ${unit}`}
            onSubmitEditing={save}
          />
          <Text style={ui.title}>{unit}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={!valid}
            onPress={save}
            style={[ui.button, !valid && styles.saveOff]}
          >
            <Text style={ui.buttonText}>Save</Text>
          </Pressable>
        </View>
        {log.length > 0 && (
          <View style={styles.history}>
            {log
              .slice(-5)
              .reverse()
              .map((e) => (
                <View key={e.day} style={styles.historyRow}>
                  <Text style={ui.body}>{e.day}</Text>
                  <Text style={ui.item}>
                    {formatWeight(e.kg, pounds)} {unit}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${e.day}`}
                    hitSlop={15}
                    onPress={() =>
                      askToConfirm({
                        title: 'Delete this weight?',
                        body: `${e.day}: ${formatWeight(e.kg, pounds)} ${unit}`,
                        action: 'Delete',
                        onYes: () => setLog(log.filter((x) => x.day !== e.day)),
                      })
                    }
                  >
                    <Ionicons name="trash-outline" size={18} color={ink.muted} />
                  </Pressable>
                </View>
              ))}
          </View>
        )}
      </EditorModal>
    </>
  );
}
