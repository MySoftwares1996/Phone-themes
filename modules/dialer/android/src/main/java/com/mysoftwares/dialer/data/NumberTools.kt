package com.mysoftwares.dialer.data

import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.BlockedNumberContract
import android.provider.CallLog

/** Small system-intent helpers shared by Recents, the keypad and the call-ended screen. */
object NumberTools {
    private fun start(ctx: Context, intent: Intent) {
        try {
            ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
            // No app can handle it (e.g. tablets without SMS); nothing sensible to do.
        }
    }

    fun sendMessage(ctx: Context, number: String) =
        start(ctx, Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", number, null)))

    /** Removes the given call-log rows. Returns false when the permission is missing. */
    fun deleteFromHistory(ctx: Context, ids: List<Long>): Boolean {
        if (ids.isEmpty()) return true
        return try {
            ctx.contentResolver.delete(
                CallLog.Calls.CONTENT_URI,
                "${CallLog.Calls._ID} IN (${ids.joinToString(",")})",
                null,
            )
            true
        } catch (_: SecurityException) {
            false
        }
    }
}

/** Telecom's block list. Only the default dialer (or system) may read or change it. */
object BlockedNumbers {
    class Entry(val id: Long, val number: String)

    fun available(ctx: Context): Boolean =
        runCatching { BlockedNumberContract.canCurrentUserBlockNumbers(ctx) }.getOrDefault(false)

    fun list(ctx: Context): List<Entry> {
        if (!available(ctx)) return emptyList()
        return runCatching {
            ctx.contentResolver.query(
                BlockedNumberContract.BlockedNumbers.CONTENT_URI,
                arrayOf(BlockedNumberContract.BlockedNumbers.COLUMN_ID, BlockedNumberContract.BlockedNumbers.COLUMN_ORIGINAL_NUMBER),
                null, null, null,
            )?.use { c ->
                buildList { while (c.moveToNext()) add(Entry(c.getLong(0), c.getString(1).orEmpty())) }
            }.orEmpty()
        }.getOrDefault(emptyList())
    }

    fun isBlocked(ctx: Context, number: String): Boolean =
        available(ctx) && runCatching { BlockedNumberContract.isBlocked(ctx, number) }.getOrDefault(false)

    /** Returns false if blocking is not allowed (not the default dialer) or the number is invalid. */
    fun block(ctx: Context, number: String): Boolean {
        if (number.isBlank() || !available(ctx)) return false
        return runCatching {
            val v = ContentValues().apply { put(BlockedNumberContract.BlockedNumbers.COLUMN_ORIGINAL_NUMBER, number) }
            ctx.contentResolver.insert(BlockedNumberContract.BlockedNumbers.CONTENT_URI, v) != null
        }.getOrDefault(false)
    }

    fun unblock(ctx: Context, number: String): Boolean {
        if (!available(ctx)) return false
        return runCatching { BlockedNumberContract.unblock(ctx, number) > 0 }.getOrDefault(false)
    }
}
