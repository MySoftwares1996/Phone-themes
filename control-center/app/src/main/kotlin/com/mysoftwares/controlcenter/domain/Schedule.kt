package com.mysoftwares.controlcenter.domain

import com.mysoftwares.controlcenter.data.Reminder
import com.mysoftwares.controlcenter.data.Repeat
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit

const val SNOOZE_MS = 10 * 60_000L

/**
 * The first time of a repeating series after [now], counted from the start so that a monthly
 * reminder on the 31st comes back to the 31st, and clock changes keep the same time of day.
 */
fun nextAfter(startAt: Long, repeat: Repeat, now: Long, zone: ZoneId = ZoneId.systemDefault()): Long? {
    val unit = when (repeat) {
        Repeat.NONE -> return null
        Repeat.DAILY -> ChronoUnit.DAYS
        Repeat.WEEKLY -> ChronoUnit.WEEKS
        Repeat.MONTHLY -> ChronoUnit.MONTHS
    }
    if (startAt > now) return startAt
    val start = Instant.ofEpochMilli(startAt).atZone(zone)
    var n = unit.between(start, Instant.ofEpochMilli(now).atZone(zone)).coerceAtLeast(0)
    while (true) {
        val at = start.plus(n, unit).toInstant().toEpochMilli()
        if (at > now) return at
        n++
    }
}

/** The reminder as it should be kept after it has rung at [now]. */
fun afterRinging(r: Reminder, now: Long, zone: ZoneId = ZoneId.systemDefault()): Reminder =
    r.copy(dueAt = nextAfter(r.startAt, r.repeat, now, zone))

/** A one-time reminder needs a time still to come; a repeating one finds its own next time. */
fun canSave(title: String, startAt: Long, repeat: Repeat, now: Long): Boolean =
    title.isNotBlank() && (repeat != Repeat.NONE || startAt > now)
