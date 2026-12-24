package com.mysoftwares.controlcenter.domain

import com.mysoftwares.controlcenter.data.NotificationItem
import com.mysoftwares.controlcenter.data.Rule

/** A rule with no condition would catch everything by accident, so it catches nothing. */
fun Rule.hasCondition(): Boolean = packageName != null || keyword.isNotBlank() || category != null

fun Rule.hasAction(): Boolean = setCategory != null || markImportant || pin || archive || alert

/** [words] is the title and text as they arrived, before anything was hidden. */
fun Rule.matches(item: NotificationItem, words: String): Boolean =
    enabled && hasCondition() &&
        (packageName == null || packageName == item.packageName) &&
        (keyword.isBlank() || words.contains(keyword.trim(), ignoreCase = true)) &&
        (category == null || category == item.category)

data class Ruled(val item: NotificationItem, val alert: Boolean)

/** Every matching rule applies, in the order made; a later one's category wins. */
fun applyRules(rules: List<Rule>, item: NotificationItem, words: String): Ruled {
    var out = item
    var alert = false
    // Conditions look at the item as it arrived, not as earlier rules left it.
    rules.filter { it.matches(item, words) }.forEach {
        out = out.copy(
            category = it.setCategory ?: out.category,
            important = out.important || it.markImportant,
            pinned = out.pinned || it.pin,
            archived = out.archived || it.archive,
        )
        alert = alert || it.alert
    }
    return Ruled(out, alert)
}
