package com.mysoftwares.dialer.call

import android.content.Context
import androidx.core.app.NotificationCompat
import com.mysoftwares.dialer.R
import com.mysoftwares.dialer.data.AppPrefs

/** With "Hide callers on the lock screen" on, a locked phone shows only a generic title; the details appear after unlocking. */
object LockScreenPrivacy {
    fun apply(ctx: Context, builder: NotificationCompat.Builder, channel: String, publicTitle: String) {
        if (!AppPrefs.hideOnLockScreen(ctx)) return
        builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        builder.setPublicVersion(
            NotificationCompat.Builder(ctx, channel).setSmallIcon(R.drawable.dialer_ic_stat_call).setContentTitle(publicTitle).build(),
        )
    }
}
