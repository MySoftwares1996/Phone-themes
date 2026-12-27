package com.mysoftwares.dialer.call

import android.net.Uri
import android.provider.ContactsContract.PhoneLookup
import android.telecom.Call
import android.telecom.CallScreeningService
import com.mysoftwares.dialer.data.AppPrefs
import com.mysoftwares.dialer.data.SpamFilter
import com.mysoftwares.dialer.data.SpamList
import com.mysoftwares.dialer.data.classify

/**
 * Looks at every incoming call before it rings. Promotional numbers are rejected (and stay in Recents);
 * with "Silence unknown callers" on, callers who are not saved contacts ring silently. A number in the
 * user's contacts is never touched.
 */
class SpamScreeningService : CallScreeningService() {
    override fun onCreate() {
        super.onCreate()
        com.mysoftwares.dialer.diag.CrashLog.install(this)
    }

    override fun onScreenCall(details: Call.Details) {
        val answer = CallResponse.Builder()
        SpamList.refreshIfStale(this)
        try {
            if (details.callDirection == Call.Details.DIRECTION_INCOMING) {
                val number = details.handle?.takeIf { it.scheme == "tel" }?.schemeSpecificPart
                val saved = number != null && isSaved(number)
                val verdict = if (saved) "saved contact" else SpamFilter.classify(this, number).name
                com.mysoftwares.dialer.diag.AppLog.log("screen", "incoming call: $verdict")
                when {
                    !saved && AppPrefs.blockSpam(this) && SpamFilter.classify(this, number) != SpamFilter.Kind.NONE ->
                        answer.setDisallowCall(true).setRejectCall(true).setSkipNotification(true)
                    !saved && canReadContacts() && AppPrefs.silenceUnknown(this) -> answer.setSilenceCall(true)
                    focusSilences(number, saved) -> answer.setSilenceCall(true)
                }
            }
        } catch (_: Exception) {
            // Screening must never stop a real call from ringing.
        }
        respondToCall(details, answer.build())
    }

    /** Focus mode: true when this call should ring silently. Remembers silenced callers so a quick second call rings. */
    private fun focusSilences(number: String?, saved: Boolean): Boolean {
        val cal = java.util.Calendar.getInstance()
        val minutes = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE)
        val now = System.currentTimeMillis()
        val manual = FocusMode.manualOn(AppPrefs.focusNow(this), AppPrefs.focusUntil(this), now)
        if (!FocusMode.active(manual, AppPrefs.focusScheduled(this), AppPrefs.focusFrom(this), AppPrefs.focusTo(this), minutes)) return false
        val key = FocusMode.keyOf(number)
        val store = getSharedPreferences("dialer_focus_calls", MODE_PRIVATE)
        // Forget callers from earlier days: only the last three minutes matter.
        store.all.mapValues { (it.value as? Long) ?: 0L }.let { all -> FocusMode.expired(all, now).forEach { store.edit().remove(it).apply() } }
        val last = key?.let { store.getLong(it, 0L).takeIf { t -> t > 0 } }
        val verdict = FocusMode.verdict(
            active = true,
            favourite = number != null && isFavourite(number),
            saved = saved,
            allowAllSaved = AppPrefs.focusAllowAllSaved(this),
            repeatRings = AppPrefs.focusRepeatRings(this),
            lastSilencedAt = last,
            now = now,
        )
        com.mysoftwares.dialer.diag.AppLog.log("screen", "focus mode: ${verdict.name}")
        if (verdict == FocusMode.Verdict.SILENCE && key != null) store.edit().putLong(key, now).apply()
        return verdict == FocusMode.Verdict.SILENCE
    }

    private fun isFavourite(number: String): Boolean = runCatching {
        contentResolver.query(Uri.withAppendedPath(PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number)), arrayOf(PhoneLookup.STARRED), null, null, null)
            ?.use { it.moveToFirst() && it.getInt(0) == 1 }
    }.getOrNull() == true

    private fun canReadContacts() =
        checkSelfPermission(android.Manifest.permission.READ_CONTACTS) == android.content.pm.PackageManager.PERMISSION_GRANTED

    private fun isSaved(number: String): Boolean = runCatching {
        contentResolver.query(Uri.withAppendedPath(PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number)), arrayOf(PhoneLookup._ID), null, null, null)
            ?.use { it.moveToFirst() } == true
    }.getOrDefault(false)
}
