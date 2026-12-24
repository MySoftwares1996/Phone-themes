package com.mysoftwares.controlcenter.data

import com.mysoftwares.controlcenter.domain.Classifier
import com.mysoftwares.controlcenter.domain.applyRules
import javax.inject.Inject
import javax.inject.Singleton

/** A notification as the phone delivered it, before anything is stored. */
data class Incoming(
    val key: String,
    val whenMs: Long,
    val postedAt: Long,
    val packageName: String,
    val appName: String,
    val title: String,
    val text: String,
    val androidCategory: String?,
)

/** What was stored, and whether a rule asked for an alert. */
data class Stored(val item: NotificationItem, val alert: Boolean)

@Singleton
class NotificationRepository @Inject constructor(
    private val dao: NotificationDao,
    private val rules: RuleDao,
    private val prefs: Prefs,
) {
    /** Null when history is off, the app is left out, or this one is already there. */
    suspend fun add(n: Incoming): Stored? {
        val settings = prefs.current()
        if (!settings.record || n.packageName in settings.excluded) return null
        val c = Classifier.classify(n.packageName, n.title, n.text, n.androidCategory)
        val item = NotificationItem(
            key = n.key, whenMs = n.whenMs, postedAt = n.postedAt, packageName = n.packageName, appName = n.appName,
            title = c.title, text = c.text, category = c.category, kind = c.kind, sensitive = c.sensitive,
            important = Classifier.isImportant(c.kind),
        )
        val ruled = applyRules(rules.active(), item, "${n.title}\n${n.text}")
        val id = dao.insert(ruled.item)
        return if (id == -1L) null else Stored(ruled.item.copy(id = id), ruled.alert)
    }

    suspend fun cleanUp(now: Long = System.currentTimeMillis()) {
        val days = prefs.current().retentionDays
        if (days > 0) dao.deleteOlder(now - days * 86_400_000L)
    }
}
