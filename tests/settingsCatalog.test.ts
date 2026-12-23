import { PAGE_TITLES, SEARCH, searchSettings } from '../src/components/settings/catalog';

describe('Settings', () => {
  it('has three groups, and every search result opens one of them', () => {
    expect(Object.keys(PAGE_TITLES)).toEqual(['look', 'home', 'help']);
    for (const e of SEARCH) expect(PAGE_TITLES[e.route]).toBeTruthy();
  });

  it('finds nothing of the removed setup page', () => {
    for (const q of ['auto-start', 'battery limits', 'setup prompts', 'default home app']) expect(searchSettings(q)).toEqual([]);
  });

  it('leads a search for notification access to the badges that need it', () => {
    expect(searchSettings('notification access').map((e) => e.title)).toEqual(['Unread badges']);
  });
});
