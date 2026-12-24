package com.mysoftwares.dialer.data

import android.content.Context

/** Small typed wrapper over SharedPreferences for user settings. */
object AppPrefs {
    private fun p(ctx: Context) = ctx.getSharedPreferences("dialer_settings", Context.MODE_PRIVATE)

    fun autoUpdate(ctx: Context) = p(ctx).getBoolean("auto_update", true)
    fun setAutoUpdate(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("auto_update", v).apply()

    fun updateOnMobile(ctx: Context) = p(ctx).getBoolean("update_mobile", false)
    fun setUpdateOnMobile(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("update_mobile", v).apply()

    /** When false the recording warning is shown only the first time. */
    fun askBeforeEveryRecording(ctx: Context) = p(ctx).getBoolean("ask_record", false)
    fun setAskBeforeEveryRecording(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("ask_record", v).apply()

    fun recordingConsentGiven(ctx: Context) = p(ctx).getBoolean("consent", false)
    fun setRecordingConsentGiven(ctx: Context) = p(ctx).edit().putBoolean("consent", true).apply()

    fun lastUpdateError(ctx: Context): String? = p(ctx).getString("update_error", null)
    fun setLastUpdateError(ctx: Context, msg: String?) = p(ctx).edit().putString("update_error", msg).apply()

    fun defaultSimId(ctx: Context): String? = p(ctx).getString("default_sim", null)
    fun setDefaultSimId(ctx: Context, id: String?) = p(ctx).edit().putString("default_sim", id).apply()

    /** Reject promotional (telemarketer) calls before they ring. */
    fun blockSpam(ctx: Context) = p(ctx).getBoolean("block_spam", true)

    /** Also check numbers against the downloaded community spam list. */
    fun communitySpam(ctx: Context) = p(ctx).getBoolean("community_spam", true)

    /** Ring silently for callers who are not saved contacts. */
    fun silenceUnknown(ctx: Context) = p(ctx).getBoolean("silence_unknown", false)

    /** Start calls on the phone's earpiece even when a Bluetooth device is connected. */
    fun preferEarpiece(ctx: Context) = p(ctx).getBoolean("prefer_earpiece", false)

    /** Dial-pad feedback. */
    fun dialTones(ctx: Context) = p(ctx).getBoolean("dial_tones", true)
    fun setDialTones(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("dial_tones", v).apply()

    fun dialVibrate(ctx: Context) = p(ctx).getBoolean("dial_vibrate", true)
    fun setDialVibrate(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("dial_vibrate", v).apply()

    /** 0 = follow system, 1 = dark, 2 = light. */
    fun themeMode(ctx: Context) = p(ctx).getInt("theme_mode", 0)
    fun setThemeMode(ctx: Context, v: Int) = p(ctx).edit().putInt("theme_mode", v).apply()

    /** A release the user chose not to be notified about. */
    fun skippedVersion(ctx: Context): String? = p(ctx).getString("skipped_version", null)
    fun setSkippedVersion(ctx: Context, v: String?) = p(ctx).edit().putString("skipped_version", v).apply()

    /** Speed dial: digit 2..9 -> phone number. */
    fun speedDial(ctx: Context, digit: String): String? = p(ctx).getString("speed_$digit", null)
    fun setSpeedDial(ctx: Context, digit: String, number: String?) = p(ctx).edit().putString("speed_$digit", number).apply()

    fun flashOnRing(ctx: Context) = p(ctx).getBoolean("flash_ring", false)
    fun setFlashOnRing(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("flash_ring", v).apply()

    fun flipToSilence(ctx: Context) = p(ctx).getBoolean("flip_silence", false)
    fun setFlipToSilence(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("flip_silence", v).apply()

    fun keepScreenOn(ctx: Context) = p(ctx).getBoolean("keep_screen", false)
    fun setKeepScreenOn(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("keep_screen", v).apply()

    fun bigButtons(ctx: Context) = p(ctx).getBoolean("big_buttons", false)
    fun setBigButtons(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("big_buttons", v).apply()

    fun speakCaller(ctx: Context) = p(ctx).getBoolean("speak_caller", false)
    fun setSpeakCaller(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("speak_caller", v).apply()

    /** Days to keep recordings; 0 = forever. */
    fun recordingRetentionDays(ctx: Context) = p(ctx).getInt("retention_days", 0)
    fun setRecordingRetentionDays(ctx: Context, v: Int) = p(ctx).edit().putInt("retention_days", v).apply()

    /** Focus mode: only favourites (or all contacts) ring; see [com.mysoftwares.dialer.call.FocusMode]. */
    fun focusNow(ctx: Context) = p(ctx).getBoolean("focus_now", false)
    /** When a timed "Focus Now" ends, in ms since 1970; 0 = until turned off. */
    fun focusUntil(ctx: Context) = p(ctx).getString("focus_until", null)?.toLongOrNull() ?: 0L
    fun focusScheduled(ctx: Context) = p(ctx).getBoolean("focus_sched", false)
    fun focusFrom(ctx: Context) = p(ctx).getInt("focus_from", 22 * 60)
    fun focusTo(ctx: Context) = p(ctx).getInt("focus_to", 7 * 60)
    fun focusAllowAllSaved(ctx: Context) = p(ctx).getInt("focus_allow", 0) == 1
    fun focusRepeatRings(ctx: Context) = p(ctx).getBoolean("focus_repeat", true)

    /** Missed-call and reminder notifications show only "Missed call" on the lock screen, not who it was. */
    fun hideOnLockScreen(ctx: Context) = p(ctx).getBoolean("hide_lock", false)

    /** A morning notification listing missed calls you have not returned. */
    fun missedDigest(ctx: Context) = p(ctx).getBoolean("missed_digest", true)
}
