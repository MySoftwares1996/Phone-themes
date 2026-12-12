package expo.modules.launcherkit

import android.app.ActivityOptions
import android.app.Notification
import android.app.RemoteInput
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Base64
import java.io.ByteArrayOutputStream

/**
 * Reads the phone's notifications for the launcher's glass notification centre,
 * and gives access to what is playing (media sessions need a notification
 * listener). Enabled by the user in "Notification access".
 */
class NotificationCenterService : NotificationListenerService() {
  override fun onListenerConnected() {
    instance = this
    version++ // the list was empty while we were disconnected: have callers read it again
  }

  override fun onListenerDisconnected() {
    if (instance === this) instance = null
    version++
    // Some phones unbind listeners of apps in the background: ask to be bound again.
    try {
      NotificationListenerService.requestRebind(ComponentName(this, NotificationCenterService::class.java))
    } catch (e: Exception) {
    }
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    super.onDestroy()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    version++
  }

  override fun onNotificationRemoved(sbn: StatusBarNotification?) {
    version++
  }

  companion object {
    @Volatile
    var instance: NotificationCenterService? = null
      private set

    /** Bumped whenever a notification arrives or goes, so callers can skip unchanged reads. */
    @Volatile
    var version = 0
      private set

    fun hasAccess(context: Context): Boolean {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
      val me = ComponentName(context, NotificationCenterService::class.java)
      return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    /** Asks Android to bind the listener again when access is on but it isn't connected. */
    private fun rebindIfNeeded(context: Context) {
      if (instance != null || !hasAccess(context)) return
      try {
        NotificationListenerService.requestRebind(ComponentName(context, NotificationCenterService::class.java))
      } catch (e: Exception) {
      }
    }

    private fun lastLine(extras: android.os.Bundle): String? {
      val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
      val inbox = lines?.lastOrNull { !it.isNullOrBlank() }?.toString()
      if (inbox != null) return inbox
      @Suppress("DEPRECATION")
      val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
      val last = messages?.lastOrNull() as? android.os.Bundle ?: return null
      return last.getCharSequence("text")?.toString()
    }

    /**
     * The buttons the app put on the notification (Reply, Mark as read, Archive, ...), at most
     * three. `reply` is true when the button takes typed text (an inline reply).
     */
    private fun actionsOf(n: Notification): List<Map<String, Any?>> {
      val actions = n.actions ?: return emptyList()
      return actions.mapIndexedNotNull { index, a ->
        val title = a.title?.toString()
        if (title.isNullOrBlank() || a.actionIntent == null) return@mapIndexedNotNull null
        val input = a.remoteInputs?.firstOrNull { it.allowFreeFormInput }
        mapOf(
          "index" to index,
          "title" to title,
          "reply" to (input != null),
          "hint" to input?.label?.toString(),
        )
      }.take(3)
    }

    /**
     * Runs one of a notification's buttons. With [reply] text, fills the button's reply field first
     * (an inline reply), the same way the system shade does.
     */
    fun act(context: Context, key: String, index: Int, reply: String?): Boolean {
      val service = instance ?: return false
      val sbn = service.activeNotifications?.firstOrNull { it.key == key } ?: return false
      val action = sbn.notification.actions?.getOrNull(index) ?: return false
      val pending = action.actionIntent ?: return false
      return try {
        val fill = android.content.Intent()
        val inputs = action.remoteInputs
        if (reply != null && inputs != null && inputs.isNotEmpty()) {
          val results = android.os.Bundle()
          val target = inputs.firstOrNull { it.allowFreeFormInput } ?: inputs[0]
          results.putCharSequence(target.resultKey, reply)
          RemoteInput.addResultsToIntent(inputs, fill, results)
        }
        if (Build.VERSION.SDK_INT >= 34) {
          val options = ActivityOptions.makeBasic()
            .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
          pending.send(context, 0, fill, null, null, null, options.toBundle())
        } else {
          pending.send(context, 0, fill)
        }
        true
      } catch (e: Exception) {
        false
      }
    }

    fun list(context: Context): List<Map<String, Any?>> {
      val service = instance
      if (service == null) {
        rebindIfNeeded(context)
        return emptyList()
      }
      val pm = context.packageManager
      val labels = HashMap<String, String>()
      val active = try { service.activeNotifications } catch (e: Exception) { null } ?: return emptyList()
      // A "group summary" is hidden only when its own notifications are shown instead.
      val groupsWithChildren = active
        .filter { it.notification.flags and Notification.FLAG_GROUP_SUMMARY == 0 }
        .map { it.packageName + "|" + it.notification.group }
        .toSet()
      return active
        .filter { sbn ->
          val n = sbn.notification
          val summaryShown = n.flags and Notification.FLAG_GROUP_SUMMARY != 0 &&
            (sbn.packageName + "|" + n.group) in groupsWithChildren
          !summaryShown &&
            n.flags and Notification.FLAG_FOREGROUND_SERVICE == 0 &&
            (sbn.isClearable || n.flags and Notification.FLAG_ONGOING_EVENT == 0)
        }
        .mapNotNull { sbn ->
          val extras = sbn.notification.extras
          val title = (extras.getCharSequence(Notification.EXTRA_TITLE_BIG) ?: extras.getCharSequence(Notification.EXTRA_TITLE))?.toString()
          val text = (
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
              ?: extras.getCharSequence(Notification.EXTRA_TEXT)
              ?: lastLine(extras)
              ?: extras.getCharSequence(Notification.EXTRA_SUB_TEXT)
              ?: extras.getCharSequence(Notification.EXTRA_SUMMARY_TEXT)
              ?: sbn.notification.tickerText
          )?.toString()
          if (title.isNullOrBlank() && text.isNullOrBlank()) return@mapNotNull null
          val label = labels.getOrPut(sbn.packageName) {
            try {
              pm.getApplicationLabel(pm.getApplicationInfo(sbn.packageName, 0)).toString()
            } catch (e: Exception) {
              sbn.packageName
            }
          }
          mapOf(
            "key" to sbn.key,
            "packageName" to sbn.packageName,
            "appLabel" to label,
            "title" to (title ?: ""),
            "text" to (text ?: ""),
            "postTime" to sbn.postTime.toDouble(),
            "clearable" to sbn.isClearable,
            "actions" to actionsOf(sbn.notification),
          )
        }
        .sortedByDescending { it["postTime"] as Double }
    }

    /** Opens what the notification points to; removes it when the app asked for that. */
    fun open(context: Context, key: String): Boolean {
      val service = instance ?: return false
      val sbn = service.activeNotifications?.firstOrNull { it.key == key } ?: return false
      val n = sbn.notification
      val intent = n.contentIntent
      val sent = try {
        if (intent == null) {
          false
        } else if (Build.VERSION.SDK_INT >= 34) {
          val options = ActivityOptions.makeBasic()
            .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
          intent.send(context, 0, null, null, null, null, options.toBundle())
          true
        } else {
          intent.send()
          true
        }
      } catch (e: Exception) {
        false
      }
      if (!sent) {
        context.packageManager.getLaunchIntentForPackage(sbn.packageName)?.let {
          it.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(it)
        }
      }
      if (n.flags and Notification.FLAG_AUTO_CANCEL != 0) service.cancelNotification(key)
      return true
    }

    fun dismiss(key: String): Boolean {
      val service = instance ?: return false
      service.cancelNotification(key)
      return true
    }

    fun dismissAll(): Boolean {
      val service = instance ?: return false
      service.cancelAllNotifications()
      return true
    }

    // ---- What's playing ----

    private fun controller(context: Context): MediaController? {
      if (!hasAccess(context)) return null
      return try {
        val msm = context.getSystemService(MediaSessionManager::class.java) ?: return null
        val sessions = msm.getActiveSessions(ComponentName(context, NotificationCenterService::class.java))
        sessions.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }
          ?: sessions.firstOrNull { it.metadata != null }
      } catch (e: Exception) {
        null
      }
    }

    fun nowPlaying(context: Context): Map<String, Any?>? {
      val c = controller(context) ?: return null
      val meta = c.metadata ?: return null
      val title = meta.getString(MediaMetadata.METADATA_KEY_TITLE) ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
      val artist = meta.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: meta.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
      val art = meta.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: meta.getBitmap(MediaMetadata.METADATA_KEY_ART)
      val state = c.playbackState
      val duration = meta.getLong(MediaMetadata.METADATA_KEY_DURATION)
      return mapOf(
        "packageName" to c.packageName,
        "title" to (title ?: ""),
        "artist" to (artist ?: ""),
        "playing" to (state?.state == PlaybackState.STATE_PLAYING),
        "position" to (state?.position?.toDouble() ?: 0.0),
        "duration" to duration.toDouble(),
        "art" to art?.let { toDataUri(it) },
      )
    }

    fun media(context: Context, action: String): Boolean {
      val t = controller(context)?.transportControls ?: return false
      when (action) {
        "play" -> t.play()
        "pause" -> t.pause()
        "next" -> t.skipToNext()
        "previous" -> t.skipToPrevious()
        else -> return false
      }
      return true
    }

    private fun toDataUri(bitmap: Bitmap): String {
      val size = 160
      val scaled = if (bitmap.width > size || bitmap.height > size) Bitmap.createScaledBitmap(bitmap, size, size, true) else bitmap
      val out = ByteArrayOutputStream()
      scaled.compress(Bitmap.CompressFormat.JPEG, 85, out)
      return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }
  }
}
