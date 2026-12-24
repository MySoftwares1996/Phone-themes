package com.mysoftwares.controlcenter.domain

import com.mysoftwares.controlcenter.data.Category
import com.mysoftwares.controlcenter.data.NotificationItem
import java.time.Instant
import java.time.ZoneId

enum class View { ALL, UNREAD, PINNED, IMPORTANT, ARCHIVED }

data class Filter(
    val view: View = View.ALL,
    val category: Category? = null,
    val packageName: String? = null,
    /** 1 is today, 7 the last week; null is any time. */
    val days: Int? = null,
    val query: String = "",
)

/** Midnight at the start of the first day the filter covers. */
fun since(days: Int, now: Long, zone: ZoneId): Long =
    Instant.ofEpochMilli(now).atZone(zone).toLocalDate().minusDays(days - 1L).atStartOfDay(zone).toInstant().toEpochMilli()

fun filter(items: List<NotificationItem>, f: Filter, now: Long, zone: ZoneId = ZoneId.systemDefault()): List<NotificationItem> {
    val from = f.days?.let { since(it, now, zone) }
    val query = f.query.trim()
    val found = items.filter { n ->
        when (f.view) {
            View.ALL -> !n.archived
            View.UNREAD -> !n.archived && !n.viewed
            View.PINNED -> n.pinned
            View.IMPORTANT -> !n.archived && n.important
            View.ARCHIVED -> n.archived
        } &&
            (f.category == null || n.category == f.category) &&
            (f.packageName == null || n.packageName == f.packageName) &&
            (from == null || n.postedAt >= from) &&
            (query.isEmpty() || listOf(n.title, n.text, n.appName).any { it.contains(query, ignoreCase = true) })
    }
    // Pinned first, then newest first.
    return found.sortedWith(compareByDescending<NotificationItem> { it.pinned }.thenByDescending { it.postedAt })
}

data class Stats(val today: Int, val unread: Int, val important: Int)

fun stats(items: List<NotificationItem>, now: Long, zone: ZoneId = ZoneId.systemDefault()): Stats {
    val start = since(1, now, zone)
    val shown = items.filterNot { it.archived }
    return Stats(shown.count { it.postedAt >= start }, shown.count { !it.viewed }, shown.count { it.important && !it.viewed })
}
