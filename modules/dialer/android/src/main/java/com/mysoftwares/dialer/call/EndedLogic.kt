package com.mysoftwares.dialer.call

/** Decides whether a removed call should produce the "Call ended" summary. Pure, so it is unit-tested. */
object EndedLogic {
    /** A conference's legs are removed right after it; ignore anything within this window. */
    const val DEDUPE_MS = 3000L

    fun shouldShow(wasTopLevel: Boolean, connectedAtMs: Long, anyLiveCallLeft: Boolean, nowMs: Long, lastShownMs: Long): Boolean =
        wasTopLevel && connectedAtMs > 0 && !anyLiveCallLeft && nowMs - lastShownMs > DEDUPE_MS

    fun durationSec(connectedAtMs: Long, nowMs: Long): Long = ((nowMs - connectedAtMs) / 1000).coerceAtLeast(0)
}
