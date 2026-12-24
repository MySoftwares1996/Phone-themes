package com.mysoftwares.dialer.recording

import android.content.Context
import com.mysoftwares.dialer.data.AppPrefs

/** Deletes recordings older than the user's chosen retention (0 = keep forever). */
object RecordingRetention {
    val OPTIONS = listOf(0, 7, 30, 90)

    fun isExpired(lastModifiedMs: Long, nowMs: Long, days: Int): Boolean =
        days > 0 && nowMs - lastModifiedMs > days * 86_400_000L

    fun purge(ctx: Context): Int {
        val days = AppPrefs.recordingRetentionDays(ctx)
        if (days <= 0) return 0
        val now = System.currentTimeMillis()
        var n = 0
        RecordingService.dir(ctx).listFiles { f -> f.extension == "m4a" }?.forEach {
            if (isExpired(it.lastModified(), now, days) && it.delete()) n++
        }
        return n
    }
}
