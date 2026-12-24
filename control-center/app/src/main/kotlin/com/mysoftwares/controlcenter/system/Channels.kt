package com.mysoftwares.controlcenter.system

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.data.Priority

/** Sound and vibration for each are set by the user on Android's own page for the channel. */
object Channels {
    const val ALERTS = "alerts"

    fun reminder(priority: Priority): String = "reminders_${priority.name.lowercase()}"

    fun create(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java)
        fun channel(id: String, name: Int, importance: Int) =
            NotificationChannel(id, context.getString(name), importance).apply {
                enableVibration(importance >= NotificationManager.IMPORTANCE_DEFAULT)
            }
        manager.createNotificationChannels(
            listOf(
                channel(reminder(Priority.HIGH), R.string.channel_high, NotificationManager.IMPORTANCE_HIGH),
                channel(reminder(Priority.NORMAL), R.string.channel_normal, NotificationManager.IMPORTANCE_DEFAULT),
                channel(reminder(Priority.LOW), R.string.channel_low, NotificationManager.IMPORTANCE_LOW),
                channel(ALERTS, R.string.channel_alerts, NotificationManager.IMPORTANCE_HIGH),
            ),
        )
    }
}
