package com.mysoftwares.controlcenter.system

import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.data.Incoming
import com.mysoftwares.controlcenter.data.NotificationItem
import com.mysoftwares.controlcenter.data.NotificationRepository
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * Keeps a copy of notifications for this app's history, once the user has turned on notification
 * access. It never cancels, hides or changes another app's notification.
 */
@AndroidEntryPoint
class NotificationListener : NotificationListenerService() {
    @Inject lateinit var repository: NotificationRepository

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val order = Mutex()

    override fun onListenerConnected() {
        // What is already showing; anything seen before is skipped by the database.
        runCatching { activeNotifications }.getOrNull()?.forEach(::keep)
        scope.launch { runCatching { repository.cleanUp() } }
    }

    override fun onListenerDisconnected() {
        // Android may drop the connection to save memory; ask for it back.
        runCatching { requestRebind(component(this)) }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) = keep(sbn)

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun keep(sbn: StatusBarNotification) {
        val incoming = incoming(this, sbn) ?: return
        sbn.notification.contentIntent?.let { remember(incoming.key, it) }
        scope.launch {
            order.withLock {
                runCatching {
                    val stored = repository.add(incoming) ?: return@runCatching
                    if (stored.alert) alert(stored.item)
                }
            }
        }
    }

    private fun alert(item: NotificationItem) {
        val title = getString(R.string.alert_title, item.appName)
        Notify.show(this, Notify.ALERT, item.id.toInt(), Notify.builder(this, Channels.ALERTS, "NOTIFICATIONS", title, item.title).build())
    }

    companion object {
        /** The tap action of notifications seen since the app started; cannot be saved. */
        private val taps = object : LinkedHashMap<String, PendingIntent>(16, 0.75f, true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, PendingIntent>) = size > 100
        }

        @Synchronized private fun remember(key: String, intent: PendingIntent) { taps[key] = intent }

        @Synchronized private fun tap(key: String): PendingIntent? = taps[key]

        fun component(context: Context) = ComponentName(context, NotificationListener::class.java)

        fun granted(context: Context): Boolean =
            context.getSystemService(NotificationManager::class.java).isNotificationListenerAccessGranted(component(context))

        /** Null for what is not worth keeping: our own, ongoing ones, group headers and empty ones. */
        fun incoming(context: Context, sbn: StatusBarNotification): Incoming? {
            val n = sbn.notification
            if (sbn.packageName == context.packageName) return null
            if (n.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_GROUP_SUMMARY) != 0) return null
            val extras = n.extras
            val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().trim()
            val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))
                ?.toString().orEmpty().trim()
            if (title.isEmpty() && text.isEmpty()) return null
            val appName = runCatching {
                val pm = context.packageManager
                pm.getApplicationLabel(pm.getApplicationInfo(sbn.packageName, 0)).toString()
            }.getOrDefault(sbn.packageName)
            return Incoming(sbn.key, n.`when`, sbn.postTime, sbn.packageName, appName, title, text, n.category)
        }

        /** Opens what the notification pointed to, or at least its app. False if neither works. */
        fun open(context: Context, item: NotificationItem): Boolean {
            tap(item.key)?.let { intent ->
                val options = if (Build.VERSION.SDK_INT >= 34) {
                    ActivityOptions.makeBasic()
                        .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
                        .toBundle()
                } else null
                if (runCatching { intent.send(context, 0, null, null, null, null, options) }.isSuccess) return true
            }
            val launch = context.packageManager.getLaunchIntentForPackage(item.packageName) ?: return false
            return SystemScreens.open(context, listOf(launch))
        }
    }
}
