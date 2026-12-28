import generateQr from 'qrcode-generator';
import { useDeferredValue, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Card, Heading } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { noted } from '../support/errorLog';
import { readSaved, writeSaved, type controlCenter } from './native';
import { Button, local, Note } from './parts';

export type Sheet = { kind: 'makeQr' | 'clipboard' | 'note' } | { kind: 'scanned'; text: string };

const TITLES = { makeQr: 'Make a QR code', clipboard: 'Clipboard', note: 'Quick note', scanned: 'Scanned code' };

/** The dark and light squares of a QR code, or null where the text is too long for one. */
export function qrRows(text: string): boolean[][] | null {
  try {
    const qr = generateQr(0, 'M');
    // The library takes one byte per character: other scripts are sent as UTF-8 bytes.
    qr.addData(unescape(encodeURIComponent(text)), 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (__, x) => qr.isDark(y, x)));
  } catch {
    return null;
  }
}

/** The dark squares as one drawing: a view for each made long text thousands of them, and typing stopped. */
export function qrPath(rows: boolean[][]): string {
  let path = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let end = x;
      while (row[end + 1]) end++;
      const width = end - x + 1;
      path += `M${x} ${y}h${width}v1h-${width}z`;
      x = end;
    }
  });
  return path;
}

const SIDE = 260;

function Qr({ text }: { text: string }) {
  // Typing goes first; the code follows.
  const wanted = useDeferredValue(text);
  const rows = useMemo(() => qrRows(wanted), [wanted]);
  const path = useMemo(() => rows && qrPath(rows), [rows]);
  if (!rows || !path) return <Note>That is too long for a QR code.</Note>;
  return (
    <View accessible accessibilityLabel="QR code" style={styles.qr}>
      <Svg width={SIDE} height={SIDE} viewBox={`0 0 ${rows.length} ${rows.length}`}>
        <Path d={path} fill="#000000" />
      </Svg>
    </View>
  );
}

/** A small tool opened from its tile. */
export function ToolSheet({ sheet, cc, onClose }: { sheet: Sheet; cc: NonNullable<typeof controlCenter>; onClose: () => void }) {
  const [text, setText] = useState(() => {
    if (sheet.kind === 'clipboard') return cc.readClipboard();
    if (sheet.kind === 'note') return String(readSaved('note') ?? '');
    return '';
  });
  return (
    <>
      <Heading>{TITLES[sheet.kind]}</Heading>
      <Card>
        <View style={local.block}>
          {sheet.kind === 'scanned' ? (
            <>
              <Text selectable style={local.text}>{sheet.text}</Text>
              <View style={local.actions}>
                <Button title="Copy" onPress={() => cc.copyText(sheet.text)} />
                {/^https?:\/\//i.test(sheet.text) && <Button title="Open link" quiet onPress={() => Linking.openURL(sheet.text).catch(noted('controls'))} />}
              </View>
            </>
          ) : (
            <TextInput
              accessibilityLabel={TITLES[sheet.kind]}
              placeholder={sheet.kind === 'makeQr' ? 'Text or web address' : sheet.kind === 'note' ? 'Write a note' : 'Nothing copied'}
              value={text}
              multiline
              onChangeText={(next) => {
                setText(next);
                if (sheet.kind === 'note') writeSaved('note', next);
              }}
              style={[local.field, styles.box]}
            />
          )}
          {sheet.kind === 'makeQr' && text.trim() ? <Qr text={text.trim()} /> : null}
          {sheet.kind === 'clipboard' && <Button title="Copy this text" onPress={() => cc.copyText(text)} />}
          {sheet.kind === 'note' && <Note>Saved as you type.</Note>}
        </View>
      </Card>
      <Button title="Done" quiet onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 90, textAlignVertical: 'top', paddingVertical: space.sm },
  qr: { alignSelf: 'center', padding: space.lg, backgroundColor: '#FFFFFF' },
});
