package expo.modules.launcherkit

import android.app.ActivityOptions
import android.app.Notification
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
  }

  override fun onListenerDisconnected() {
    if (instance === this) instance = null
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

    fun list(context: Context): List<Map<String, Any?>> {
      val service = instance ?: return emptyList()
      val pm = context.packageManager
      val labels = HashMap<String, String>()
      val active = try { service.activeNotifications } catch (e: Exception) { null } ?: return emptyList()
      return active
        .filter { sbn ->
          val n = sbn.notification
          sbn.packageName != context.packageName &&
            n.flags and Notification.FLAG_GROUP_SUMMARY == 0 &&
            n.flags and Notification.FLAG_FOREGROUND_SERVICE == 0 &&
            (sbn.isClearable || n.flags and Notification.FLAG_ONGOING_EVENT == 0)
        }
        .mapNotNull { sbn ->
          val extras = sbn.notification.extras
          val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
          val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()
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
