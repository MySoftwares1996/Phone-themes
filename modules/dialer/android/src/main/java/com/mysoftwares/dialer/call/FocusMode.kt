package com.mysoftwares.dialer.call

/**
 * Focus mode decisions, kept free of Android types so they can be unit tested.
 * While Focus is on, only favourites (or all saved contacts, if chosen) ring. Everyone else rings silently and is
 * still logged as a missed call. A second call from the same number within three minutes rings, because that is
 * the usual sign of something urgent.
 */
object FocusMode {
    const val REPEAT_WINDOW_MS = 3 * 60 * 1000L
    const val DAY_MS = 24 * 60 * 60 * 1000L

    enum class Verdict { RING, SILENCE }

    /** True when [now] (minutes after midnight) is inside the daily window. A window like 22:00 to 07:00 crosses midnight. */
    fun inWindow(from: Int, to: Int, now: Int): Boolean = when {
        from == to -> false
        from < to -> now in from until to
        else -> now >= from || now < to
    }

    /** "Focus Now" is on and, if it was timed, has not run out. [untilMs] 0 means until turned off. */
    fun manualOn(on: Boolean, untilMs: Long, nowMs: Long): Boolean = on && (untilMs == 0L || nowMs < untilMs)

    /** Remembered callers older than [maxAgeMs]: they can no longer trigger the quick-second-call rule, so they are forgotten. */
    fun expired(entries: Map<String, Long>, nowMs: Long, maxAgeMs: Long = DAY_MS): List<String> =
        entries.filter { (_, at) -> nowMs - at > maxAgeMs }.keys.toList()

    fun active(manual: Boolean, scheduled: Boolean, from: Int, to: Int, now: Int): Boolean =
        manual || (scheduled && inWindow(from, to, now))

    fun verdict(
        active: Boolean,
        favourite: Boolean,
        saved: Boolean,
        allowAllSaved: Boolean,
        repeatRings: Boolean,
        lastSilencedAt: Long?,
        now: Long,
    ): Verdict = when {
        !active -> Verdict.RING
        favourite -> Verdict.RING
        saved && allowAllSaved -> Verdict.RING
        repeatRings && lastSilencedAt != null && now - lastSilencedAt in 0..REPEAT_WINDOW_MS -> Verdict.RING
        else -> Verdict.SILENCE
    }

    /** Same number in any format: the last nine digits. Null for a private number. */
    fun keyOf(number: String?): String? = number?.filter(Char::isDigit)?.takeLast(9)?.takeIf { it.length >= 5 }
}
