module.exports = ({ tap, tapLike, word, wait, hold, drag, scroll, keys }) => {
  const classic = { calls_view: 1 }; const seen = { missed_seen: String(Date.parse('2027-01-02T15:00:00+05:30')) };
  return {
  recents: { q: { prefs: seen } }, recents2: { q: {}, do: [scroll(420)] },
  filter: { q: {}, do: [tapLike('Filter, now')], last: 500 },
  missed: { q: {}, do: [tapLike('Filter, now'), word('Missed')], last: 600 },
  today: { q: {}, do: [tapLike('Today: ')], last: 600 },
  choose: { q: {}, do: [tap('Edit'), tapLike('98765 00000, '), tapLike('Ravi Kumar, ')], last: 600 },
  menu: { q: {}, do: [hold('[aria-label^="Amma"]')] },
  delq: { q: {}, do: [hold('[aria-label^="Amma"]'), word('Delete from Recents')], last: 600 },
  swipel: { q: {}, do: [drag('[aria-label^="Amma, "]', -170, 0)], last: 700 },
  swiper: { q: {}, do: [drag('[aria-label^="Amma, "]', 120, 0, true)], last: 200 },
  favmenu: { q: {}, do: [hold('[aria-label="Call Ravi Kumar"]')] },
  favs: { q: { tab: 0, prefs: { ...classic, speed_2: '9876543210' } } }, classic: { q: { tab: 1, prefs: classic } },
  contacts: { q: { tab: 2 } }, contacts2: { q: { tab: 2 }, do: [scroll(420)] },
  keypad: { q: { tab: 3 } }, keypad2: { q: { tab: 3 }, do: [keys('728')] }, keypad3: { q: { tab: 3 }, do: [keys('7893012345')] },
  search: { q: {}, do: [tap('Search')], last: 500 }, search2: { q: {}, do: [tap('Search'), (p) => p.keyboard.type('ra')], last: 600 },
  bar: { q: { call: 'active', bar: 1 } },
  };
};
const base = module.exports;
module.exports = (h) => { const { tap, tapLike, word, wait, hold, drag, scroll, keys } = h; return { ...base(h),
  contact: { q: { lightbar: 1 }, do: [tapLike('Ravi Kumar, ')], last: 900 }, contact2: { q: { lightbar: 1 }, do: [tapLike('Ravi Kumar, '), wait(600), scroll(330)], last: 500 },
  contact3: { q: { lightbar: 1 }, do: [tapLike('Nanna, ')], last: 900 }, contact4: { q: { lightbar: 1 }, do: [tapLike('Ravi Kumar, '), wait(600), scroll(1400)], last: 500 }, unknown: { q: { lightbar: 1 }, do: [tapLike('98765 00000, ')], last: 900 },
  edit: { q: {}, do: [tapLike('Ravi Kumar, '), wait(500), tap('Edit contact')], last: 900 }, newc: { q: { tab: 2 }, do: [tap('New contact')], last: 900 }, pick: { q: {}, do: [tap('Add favourite')], last: 700 }, addnum: { q: { tab: 3 }, do: [keys('7893012345'), tap('Add to contacts')], last: 700 },
}; };
const second = module.exports;
module.exports = (h) => { const { tap, tapLike, word, wait, hold, drag, scroll, keys } = h; const inList = (name) => (p) => p.locator(`[aria-label="${name}"]`).last().click({ timeout: 4000 }); const set = (name, ...more) => ({ q: {}, do: [tap('Settings'), inList(name), ...more], last: 700 }); const on = (call, more = {}) => ({ q: { call, ...more }, last: 500 });
  return { ...second(h),
  settings: { q: {}, do: [tap('Settings')], last: 700 }, sCalls: set('Calls'), sCalls2: set('Calls', wait(300), scroll(620)), sCalls3: set('Calls', wait(300), scroll(1500)), sVoice: set('Voice clarity'), sRec: set('Recordings'), sBlocked: set('Blocked numbers'), sClean: set('Clean up contacts'), sLook: set('Display and sounds'), sAbout: set('Backup and help'), sAbout2: set('Backup and help', wait(300), scroll(900)),
  welcome: { q: { welcome: 1 } }, notdefault: { q: { notdefault: 1 } }, empty: { q: { empty: 1, nofav: 1 } }, sim: { q: { prefs: { default_sim: null } }, do: [tap('Call Ravi Kumar')], last: 700 }, locked: { q: { prefs: { app_lock: true } } }, recmenu: { q: {}, do: [tap('Settings'), tap('Recordings'), wait(400), hold('[aria-label="Amma"]')], last: 600 },
  cDial: on('dialing'), cPlain: on('plain'), cActive: on('active'), cLetter: on('letter'), cRec: on('recording'), cHold: on('hold'), cTwo: on('two'), cMerge: on('merge'), cPeople: on('people'), cRing: on('ringing'), cRing2: on('ringing', { prefs: { call_style: 1 } }), cUnknown: on('unknown'), cSpam: on('spam', { prefs: { call_style: 1 } }), cEnd: on('ended'), cEndNew: on('endednew'), cEndRec: on('ended', { recorded: 1 }),
  cMore: { ...on('active'), do: [tap('More')] }, cMore2: { ...on('merge'), do: [tap('More')] }, cPad: { ...on('active'), do: [tap('Keypad')] }, cPad2: { ...on('active'), do: [tap('Keypad'), keys('128')] }, cNote: { ...on('active'), do: [tap('More'), word('Call Note')], last: 800 }, cAudio: { ...on('two'), do: [tap('Audio')], last: 700 }, cAsk: { ...on('active'), do: [tap('Record this call')], last: 700 }, cWho: { ...on('people'), do: [tap('People')], last: 800 }, cRemind: { ...on('ringing'), do: [tap('Remind Me')], last: 700 }, cReply: { ...on('ringing'), do: [tap('Message')], last: 800 },
  bDial: on('dialing', { big: 1 }), bRec: on('recording', { big: 1 }), bPad: { ...on('active', { big: 1 }), do: [tap('Keypad')] }, bRing: on('ringing', { big: 1, prefs: { call_style: 1 } }), bSlide: on('ringing', { big: 1 }),
  wActive: { ...on('active', { big: 1 }), size: [789, 359] }, wPad: { ...on('active', { big: 1 }), size: [789, 359], do: [tap('Keypad')] }, wRing: { ...on('ringing'), size: [789, 359] }, lActive: { ...on('two', { big: 1 }), size: [320, 568] }, lRing: { ...on('unknown', { prefs: { call_style: 1 } }), size: [320, 568] }, lEnd: { ...on('endednew'), size: [320, 568] },
}; };
