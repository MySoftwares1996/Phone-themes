import {
  ContactForm, displayNameOf, emptyForm, formatEventDate, hasContent, initialsOf, normalizeEventDate, toSaveJson, typeName,
} from '../../src/dialer/logic/contactForm';
import {describeNumber} from '../../src/dialer/logic/number';
import {digitRange, splitAt, t9Range} from '../../src/dialer/logic/highlight';
import {parseRecording, recordingMatches} from '../../src/dialer/logic/recordings';

const form = (over: Partial<ContactForm> = {}): ContactForm => ({...emptyForm(), contactId: 7, rawContactId: 70, ...over});

test('display name follows Android order, suffix after a comma', () => {
  const n = {...emptyForm().name!, given: 'Vishnu', family: 'Marri', suffix: 'Accounts'};
  expect(displayNameOf(n)).toBe('Vishnu Marri, Accounts');
  expect(displayNameOf({...n, prefix: 'Dr', middle: 'K', suffix: ''})).toBe('Dr Vishnu K Marri');
  expect(displayNameOf(null)).toBe('');
});

test('initials work for Latin and Indian scripts and skip numbers', () => {
  expect(initialsOf('Vishnu Marri')).toBe('VM');
  expect(initialsOf('ramesh')).toBe('R');
  expect(initialsOf('విష్ణు మర్రి')).toBe('వమ');
  expect(initialsOf('+91 98765')).toBe('');
});

test('type names, including custom labels', () => {
  expect(typeName('phones', 2, null)).toBe('Mobile');
  expect(typeName('phones', 0, 'Office line')).toBe('Office line');
  expect(typeName('events', 3, null)).toBe('Birthday');
  expect(typeName('phones', 99, null)).toBe('Phone');
});

test('save JSON marks unchanged rows and lists removed ones, duplicates included', () => {
  const original = form({
    phones: [
      {id: 1, value: '90016 88000', type: 2, label: null, also: [11]},
      {id: 2, value: '040 2345 6789', type: 3, label: null},
    ],
    emails: [{id: 3, value: 'a@b.c', type: 1, label: null}],
  });
  const edited = form({
    phones: [
      {id: 1, value: '90016 88000', type: 2, label: null, also: [11]},
      {id: -1, value: ' 98765 43210 ', type: 2, label: null},
      {id: -1, value: '   ', type: 2, label: null},
    ],
    emails: [{id: 3, value: 'x@y.z', type: 1, label: null}],
  });
  const out = toSaveJson(original, edited, {newPhoto: 'file:///p.jpg'});
  const phones = out.phones as {id: number; value: string; changed: boolean}[];
  expect(phones).toHaveLength(2);
  expect(phones[0].changed).toBe(false);
  expect(phones[1]).toMatchObject({id: -1, value: '98765 43210', changed: true});
  expect((out.emails as {changed: boolean}[])[0].changed).toBe(true);
  expect(out.removed).toEqual([2]);
  expect(out.newPhoto).toBe('file:///p.jpg');

  const dropDupe = toSaveJson(original, form({phones: [original.phones[1]]}));
  expect(dropDupe.removed).toEqual([1, 11, 3]);
});

test('a contact needs a name, company or some detail before it can be saved', () => {
  expect(hasContent(emptyForm())).toBe(false);
  expect(hasContent(emptyForm('198'))).toBe(true);
  expect(hasContent({...emptyForm(), name: {...emptyForm().name!, given: 'A'}})).toBe(true);
});

test('event dates are read and written the way Android stores them', () => {
  expect(normalizeEventDate('21/05/1990')).toBe('1990-05-21');
  expect(normalizeEventDate('1990-5-1')).toBe('1990-05-01');
  expect(normalizeEventDate('3.7')).toBe('--07-03');
  expect(normalizeEventDate('31/13/2000')).toBeNull();
  expect(normalizeEventDate('soon')).toBeNull();
  expect(formatEventDate('1990-05-21')).toBe('21 May 1990');
  expect(formatEventDate('--07-03')).toBe('3 Jul');
  expect(formatEventDate('whenever')).toBe('whenever');
});

test('numbers are described by country and kind', () => {
  expect(describeNumber('+91 90016 88000')).toEqual({kind: 'mobile', flag: '🇮🇳', label: 'India · Mobile'});
  expect(describeNumber('9001688000').label).toBe('India · Mobile');
  expect(describeNumber('09001688000').label).toBe('India · Mobile');
  expect(describeNumber('040 2345 6789').label).toBe('Hyderabad · Landline');
  expect(describeNumber('+91 863 223 4567').label).toBe('Guntur · Landline');
  expect(describeNumber('080 4123 4567').label).toBe('India · Mobile');
  expect(describeNumber('080 2123 4567').label).toBe('Bengaluru · Landline');
  expect(describeNumber('198').label).toBe('Service number');
  expect(describeNumber('112').kind).toBe('emergency');
  expect(describeNumber('1800 180 1234').kind).toBe('tollfree');
  expect(describeNumber('+971 50 123 4567').label).toBe('United Arab Emirates');
  expect(describeNumber('+1 415 555 0100').flag).toBe('🇺🇸');
  expect(describeNumber('').kind).toBe('unknown');
});

test('keypad matches are highlighted in numbers and names', () => {
  expect(digitRange('1688', '+91 90016 88000')).toEqual([7, 12]);
  expect(splitAt('+91 90016 88000', digitRange('1688', '+91 90016 88000'))).toEqual(['+91 900', '16 88', '000']);
  expect(t9Range('266', 'Ann Lee')).toEqual([0, 3]);
  expect(t9Range('53', 'Ann Lee')).toEqual([4, 6]);
  expect(t9Range('9', 'Ann')).toBeNull();
  expect(digitRange('', '123')).toBeNull();
});

test('recordings are matched to calls by number, or by name for older files', () => {
  const r = parseRecording('Call_20261213_040312_+919001688000.m4a');
  expect(r.label).toBe('+919001688000');
  expect(new Date(r.date!).getHours()).toBe(4);
  expect(recordingMatches('Call_20261213_040312_+919001688000.m4a', '90016 88000')).toBe(true);
  expect(recordingMatches('Call_20261213_040312_+919001688000.m4a', '98765 43210')).toBe(false);
  expect(recordingMatches('Call_20261213_040312_VishnuMarri.m4a', '1', 'Vishnu Marri')).toBe(true);
  expect(parseRecording('voice.m4a')).toEqual({date: null, label: 'voice'});
});
