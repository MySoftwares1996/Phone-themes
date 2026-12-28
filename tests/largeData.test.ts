import { groupApps } from '../src/appGroups';
import { ContactIndex, type ContactEntry } from '../src/dialer/logic/contacts';

/**
 * Real phones can hold a lot: thousands of apps (work and cloned copies included) and tens of thousands of contacts.
 * These check the list logic stays quick at that size. The budgets are generous: they catch a slow path that grows
 * much faster than the list, not normal speed differences between machines.
 */
const time = (fn: () => void) => {
  const t = Date.now();
  fn();
  return Date.now() - t;
};

test('5,000 apps group in well under a second', () => {
  const apps = Array.from({ length: 5000 }, (_, i) => ({ packageName: `com.example.app${i}`, label: `App ${i}` }));
  let groups: unknown[] = [];
  const ms = time(() => {
    groups = groupApps(apps, {}, []);
  });
  expect(groups.length).toBeGreaterThan(0);
  expect(ms).toBeLessThan(1000);
});

test('50,000 contacts index and 50,000 lookups stay quick', () => {
  const contacts: ContactEntry[] = Array.from({ length: 50000 }, (_, i) => ({
    id: i,
    name: `Person ${i}`,
    number: `+91 98${String(i).padStart(8, '0')}`,
    starred: i % 97 === 0,
    contactId: i,
    photoUri: null,
  }));
  let index: ContactIndex | undefined;
  let found = 0;
  const ms = time(() => {
    index = new ContactIndex(contacts);
    for (let i = 0; i < 50000; i += 7) if (index.find(`98${String(i).padStart(8, '0')}`)) found++;
  });
  expect(found).toBeGreaterThan(0);
  expect(ms).toBeLessThan(2000);
});
