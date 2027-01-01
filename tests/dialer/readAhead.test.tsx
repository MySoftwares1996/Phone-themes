// The phone app's lists are read while the home screen rests: its first page is full at once (the owner's film of 1 January).
import React from 'react';
import renderer, {act} from 'react-test-renderer';

interface Phone {calls: object[]; reads: number; people: Promise<string>; hears: ((e: {json: string | null}) => void)[]}
jest.mock('expo', () => {
  const mockPhone: Phone = {calls: [{id: 1, number: '+910000000198', type: 1}], reads: 0, people: Promise.resolve('[]'), hears: []};
  const native = new Proxy({}, {
    get: (_t, name: string) => {
      if (name === 'addListener') return (event: string, f: (e: {json: string | null}) => void) => (event === 'dataChanged' && mockPhone.hears.push(f), {remove: () => void (mockPhone.hears = mockPhone.hears.filter(x => x !== f))});
      if (name === 'front') return () => null;
      if (name === 'getRecents') return async () => (mockPhone.reads++, JSON.stringify(mockPhone.calls));
      if (name === 'getContacts') return () => mockPhone.people;
      return async () => true;
    },
  });
  return {requireOptionalNativeModule: () => native, mockPhone};
});

import {DataProvider, readDataAhead, useData} from '../../src/dialer/data';

const {mockPhone} = jest.requireMock('expo') as {mockPhone: Phone};
const settle = async () => {
  for (let k = 0; k < 12; k++) await Promise.resolve();
};

test('what was read ahead is on the first picture, also after a change', async () => {
  jest.useFakeTimers();
  readDataAhead();
  await settle();
  expect(mockPhone.reads).toBe(1);
  // A call came in while the home screen was in front.
  mockPhone.calls = [{id: 2, number: '+910000000199', type: 3}, ...mockPhone.calls];
  mockPhone.hears.forEach(f => f({json: null}));
  jest.advanceTimersByTime(2600);
  await settle();
  const seen: number[] = [];
  function Look() {
    const {recents, ready} = useData();
    seen.push(ready ? recents.length : -1);
    return null;
  }
  let tree!: renderer.ReactTestRenderer;
  act(() => void (tree = renderer.create(<DataProvider><Look /></DataProvider>)));
  expect(seen[0]).toBe(2);
  // Its own page reads for itself from now on: one change, one read.
  await act(settle);
  const before = mockPhone.reads;
  mockPhone.hears.forEach(f => f({json: null}));
  await act(async () => {
    jest.advanceTimersByTime(6000);
    await settle();
  });
  expect(mockPhone.reads).toBe(before + 1);
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('the calls are shown as soon as they are read, though the people take longer', async () => {
  let come!: (text: string) => void;
  mockPhone.people = new Promise(done => (come = done));
  mockPhone.calls = [{id: 3, number: '+910000000198', type: 3}, ...mockPhone.calls];
  const seen: [number, number][] = [];
  function Look() {
    const {recents, contacts} = useData();
    seen.push([recents.length, contacts.length]);
    return null;
  }
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<DataProvider><Look /></DataProvider>);
    await settle();
  });
  expect(seen.at(-1)).toEqual([3, 0]);
  await act(async () => {
    come(JSON.stringify([{id: 1, name: 'Somebody', number: '+910000000198', starred: false, contactId: 1, photoUri: null}]));
    await settle();
  });
  expect(seen.at(-1)).toEqual([3, 1]);
  act(() => tree.unmount());
});
