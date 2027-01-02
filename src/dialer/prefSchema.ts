/** Settings live in the same SharedPreferences file the native side reads (same keys, same defaults). */
export const PREF_DEFAULTS = {
  ask_record: false,
  consent: false,
  dial_tones: true,
  dial_vibrate: true,
  theme_mode: 0, // 0 system, 1 dark, 2 light
  flash_ring: false,
  flip_silence: false,
  keep_screen: false,
  block_spam: true,
  prefer_earpiece: false,
  community_spam: true,
  silence_unknown: false,
  big_buttons: false,
  call_style: 0, // incoming call screen: 0 slide to answer, 1 Accept / Decline buttons
  speak_caller: false,
  focus_now: false,
  focus_sched: false,
  focus_from: 22 * 60, // minutes after midnight
  focus_to: 7 * 60,
  focus_allow: 0, // who rings in Focus: 0 favourites only, 1 all contacts
  focus_repeat: true,
  focus_until: '0', // when a timed Focus Now ends (ms since 1970, as text); '0' = until turned off
  hide_lock: false, // hide who called on the lock screen
  app_lock: false, // ask for the screen lock / fingerprint to open the app
  missed_digest: true,
  retention_days: 0,
  onboarded: false,
  default_sim: null as string | null,
  calls_view: 0, // the calls page: 0 favourites and recents together, 1 each on a page of its own
  row_calls: false, // a tap on a call in the list calls back; else it opens the person's page, as on an iPhone
  missed_seen: '0', // until when missed calls have been seen in the list (ms since 1970, as text)
};
