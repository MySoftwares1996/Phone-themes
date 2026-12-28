import generateQr from 'qrcode-generator';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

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

function Qr({ text }: { text: string }) {
  const rows = qrRows(text);
  if (!rows) return <Note>That is too long for a QR code.</Note>;
  const cell = Math.floor(260 / rows.length);
  return (
    <View accessible accessibilityLabel="QR code" style={styles.qr}>
      {rows.map((row, y) => (
        <View key={y} style={styles.line}>
          {row.map((dark, x) => (
            <View key={x} style={{ width: cell, height: cell, backgroundColor: dark ? '#000000' : '#FFFFFF' }} />
          ))}
        </View>
      ))}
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
  line: { flexDirection: 'row' },
});
