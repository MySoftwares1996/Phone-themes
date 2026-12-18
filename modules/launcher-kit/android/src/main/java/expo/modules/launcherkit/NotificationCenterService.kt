package expo.modules.launcherkit

import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationManager
import android.app.RemoteInput
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.Icon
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
    CrashLog.install(this)
    instance = this
    version++ // the list was empty while we were disconnected: have callers read it again
    changed()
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

  override fun onNotificationPosted(sbn: StatusBarNotification?, rankingMap: RankingMap?) {
    if (sbn != null) {
      val peek = peekFor(sbn, rankingMap)
      if (wantsFullScreen(sbn, rankingMap)) LockScreenActivity.current?.fullScreenAlert(sbn.key, sbn.notification.fullScreenIntent)
      seenKeys[sbn.key] = true
      if (peek > 0) {
        if (peek < 30_000 && bannerOn(this)) tellBanner(sbn)
        peekUntil = maxOf(peekUntil, System.currentTimeMillis() + peek)
        peekKey = sbn.key
        tellPeek()
      }
    }
    version++
    changed()
  }

  override fun onNotificationRemoved(sbn: StatusBarNotification?, rankingMap: RankingMap?) {
    // Its banner went with it (a call answered or declined): the theme's top row comes back at once.
    if (sbn != null && sbn.key == peekKey && peekUntil > System.currentTimeMillis()) {
      peekUntil = System.currentTimeMillis()
      tellPeek()
    }
    version++
    changed()
  }

  /**
   * How long Android shows this notification as a banner at the top (ms), or 0 when it doesn't: high importance,
   * not silenced by Do Not Disturb, not an update that alerts only once, not ongoing (except a call).
   */
  private fun peekFor(sbn: StatusBarNotification, rankingMap: RankingMap?): Long {
    if (sbn.packageName == packageName) return 0
    val n = sbn.notification
    val call = n.category == Notification.CATEGORY_CALL
    val ongoing = n.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_FOREGROUND_SERVICE) != 0
    if (ongoing && !call) return 0
    if (n.flags and Notification.FLAG_ONLY_ALERT_ONCE != 0 && seenKeys.containsKey(sbn.key)) return 0
    if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0 && n.groupAlertBehavior == Notification.GROUP_ALERT_CHILDREN) return 0
    val r = Ranking()
    if (rankingMap == null || !rankingMap.getRanking(sbn.key, r)) return 0
    if (r.importance < NotificationManager.IMPORTANCE_HIGH) return 0
    if (!r.matchesInterruptionFilter()) return 0
    if (r.suppressedVisualEffects and NotificationManager.Policy.SUPPRESSED_EFFECT_PEEK != 0) return 0
    return if (call || n.fullScreenIntent != null) 30_000 else 7_000
  }

  /**
   * A new alert that asks for the whole screen (an alarm, a timer, a reminder, a call): Android opens it over its own
   * lock, but shows only a banner while the theme's lock screen is in front. Same rules as Android's: high
   * importance, not silenced by Do Not Disturb, not an update, the phone locked.
   */
  private fun wantsFullScreen(sbn: StatusBarNotification, rankingMap: RankingMap?): Boolean {
    if (sbn.packageName == packageName) return false
    val n = sbn.notification
    if (n.fullScreenIntent == null || seenKeys.containsKey(sbn.key)) return false
    val r = Ranking()
    if (rankingMap == null || !rankingMap.getRanking(sbn.key, r)) return false
    if (r.importance < NotificationManager.IMPORTANCE_HIGH || !r.matchesInterruptionFilter()) return false
    if (r.suppressedVisualEffects and NotificationManager.Policy.SUPPRESSED_EFFECT_FULL_SCREEN_INTENT != 0) return false
    return getSystemService(android.app.KeyguardManager::class.java)?.isKeyguardLocked == true
  }

  private fun changed() {
    for (l in listeners) {
      try {
        l()
      } catch (e: Exception) {
      }
    }
  }

  companion object {
    @Volatile
    var instance: NotificationCenterService? = null
      private set

    /** Bumped whenever a notification arrives or goes, so callers can skip unchanged reads. */
    @Volatile
    var version = 0
      private set

    /** Told at once when a notification arrives or goes (the app's screens then read instead of checking on a timer). */
    val listeners = java.util.concurrent.CopyOnWriteArraySet<() -> Unit>()

    /**
     * Until when (ms since epoch) Android is likely showing a notification banner at the top. The theme's status
     * row and top-edge swipe zones sit above every window, banners included: they step aside until then, so the
     * banner can be read and tapped.
     */
    @Volatile
    var peekUntil = 0L
      private set
    @Volatile
    private var peekKey: String? = null

    /** Told of a new notification that Android would show as a banner (calls and full-screen alerts excluded). */
    val bannerListeners = java.util.concurrent.CopyOnWriteArraySet<(NotificationBanner.Data) -> Unit>()

    /** Settings > Notifications > Frosted notification banner (the app saves all its settings as one JSON text). */
    private fun bannerOn(context: Context): Boolean = try {
      val raw = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:launcherSettings", null)
      raw != null && org.json.JSONObject(raw).optBoolean("customBanner", false)
    } catch (e: Exception) {
      false
    }

    private fun tellBanner(sbn: StatusBarNotification) {
      val n = sbn.notification
      if (n.fullScreenIntent != null || n.category == Notification.CATEGORY_CALL) return
      val extras = n.extras
      val data = NotificationBanner.Data(
        sbn.key,
        sbn.packageName,
        extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty(),
        (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
      )
      for (l in bannerListeners) runCatching { l(data) }
    }

    /** Told when a banner starts or ends early. */
    val peekListeners = java.util.concurrent.CopyOnWriteArraySet<() -> Unit>()

    private fun tellPeek() {
      for (l in peekListeners) runCatching { l() }
    }

    /** Keys seen lately, so an update that alerts only once isn't taken for a new banner. */
    private val seenKeys = object : LinkedHashMap<String, Boolean>(64, 0.75f, true) {
      override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Boolean>?) = size > 200
    }

    fun peeking(): Boolean = System.currentTimeMillis() < peekUntil

    fun hasAccess(context: Context): Boolean {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
      val me = ComponentName(context, NotificationCenterService::class.java)
      return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    /** Asks Android to bind the listener again when access is on but it isn't connected. */
    fun rebindIfNeeded(context: Context) {
      if (instance != null || !hasAccess(context)) return
      try {
        NotificationListenerService.requestRebind(ComponentName(context, NotificationCenterService::class.java))
      } catch (e: Exception) {
      }
    }

    /** Encoded pictures and contact photos by notification, so a refresh doesn't draw them again. */
    private val mediaCache = object : LinkedHashMap<String, String>(32, 0.75f, true) {
      override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, String>?) = size > 40
    }

    private fun cachedMedia(key: String, make: () -> String?): String? {
      synchronized(mediaCache) { mediaCache[key]?.let { return it.ifEmpty { null } } }
      val made = try { make() } catch (e: Exception) { null }
      synchronized(mediaCache) { mediaCache[key] = made ?: "" }
      return made
    }

    private fun drawableToBitmap(d: Drawable): Bitmap? {
      if (d is BitmapDrawable && d.bitmap != null) return d.bitmap
      val w = d.intrinsicWidth.coerceAtLeast(1)
      val h = d.intrinsicHeight.coerceAtLeast(1)
      val bitmap = Bitmap.createBitmap(w.coerceAtMost(1024), h.coerceAtMost(1024), Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      d.setBounds(0, 0, canvas.width, canvas.height)
      d.draw(canvas)
      return bitmap
    }

    private fun encode(bitmap: Bitmap, maxSide: Int, quality: Int): String {
      val scale = maxSide.toFloat() / maxOf(bitmap.width, bitmap.height)
      val scaled = if (scale < 1f) {
        Bitmap.createScaledBitmap(bitmap, (bitmap.width * scale).toInt().coerceAtLeast(1), (bitmap.height * scale).toInt().coerceAtLeast(1), true)
      } else bitmap
      val out = ByteArrayOutputStream()
      scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
      return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    /** The picture of a "big picture" notification (a photo, a screenshot, a story). */
    private fun pictureOf(context: Context, sbn: StatusBarNotification): String? =
      cachedMedia("p|${sbn.key}|${sbn.postTime}") {
        val extras = sbn.notification.extras
        @Suppress("DEPRECATION")
        val direct = extras.getParcelable<android.os.Parcelable>(Notification.EXTRA_PICTURE) as? Bitmap
        @Suppress("DEPRECATION")
        val iconPicture = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          (extras.getParcelable<android.os.Parcelable>(Notification.EXTRA_PICTURE_ICON) as? Icon)
            ?.loadDrawable(context)?.let { drawableToBitmap(it) }
        } else {
          null
        }
        val bitmap = direct ?: iconPicture
        bitmap?.let { encode(it, 560, 72) }
      }

    /** The sender's photo or the app's large icon, small and square. */
    private fun avatarOf(context: Context, sbn: StatusBarNotification): String? =
      cachedMedia("a|${sbn.key}|${sbn.postTime}") {
        sbn.notification.getLargeIcon()?.loadDrawable(context)?.let { drawableToBitmap(it) }?.let { encode(it, 96, 85) }
      }

    /** A download or sync bar: max, value, or indeterminate; null when the notification has none. */
    private fun progressOf(extras: android.os.Bundle): Map<String, Any?>? {
      val max = extras.getInt(Notification.EXTRA_PROGRESS_MAX, 0)
      val indeterminate = extras.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE, false)
      if (max <= 0 && !indeterminate) return null
      return mapOf("max" to max, "value" to extras.getInt(Notification.EXTRA_PROGRESS, 0), "indeterminate" to indeterminate)
    }

    /** Hides a notification for a while; Android brings it back after [minutes]. */
    fun snooze(key: String, minutes: Int): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
      val service = instance ?: return false
      return try {
        service.snoozeNotification(key, minutes.coerceIn(1, 24 * 60) * 60_000L)
        true
      } catch (e: Exception) {
        false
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

    /**
     * The notifications to show. [light]: without pictures, avatars or buttons (for counts and icons).
     * [ongoingOnly]: just the ongoing ones, light,
     * for Live Alerts, which reads often and needs none of those.
     */
    fun list(context: Context, ongoingOnly: Boolean = false, light: Boolean = ongoingOnly): List<Map<String, Any?>> {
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
      val ranking = try { service.currentRanking } catch (e: Exception) { null }
      val rank = NotificationListenerService.Ranking()
      // "Silent" in Android's panel: low importance, or ongoing / foreground-service notifications.
      fun isSilent(sbn: StatusBarNotification): Boolean {
        val n = sbn.notification
        val ongoing = n.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_FOREGROUND_SERVICE) != 0
        val low = ranking != null && ranking.getRanking(sbn.key, rank) && rank.importance < NotificationManager.IMPORTANCE_DEFAULT
        return ongoing || low
      }
      return active
        .filter { sbn ->
          val n = sbn.notification
          val summaryShown = n.flags and Notification.FLAG_GROUP_SUMMARY != 0 &&
            (sbn.packageName + "|" + n.group) in groupsWithChildren
          // The launcher's own service notifications (control centre, incoming call) stay out.
          val ongoing = n.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_FOREGROUND_SERVICE) != 0
          !summaryShown && sbn.packageName != service.packageName && (!ongoingOnly || ongoing)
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
          val label = labels.getOrPut(sbn.packageName) {
            try {
              pm.getApplicationLabel(pm.getApplicationInfo(sbn.packageName, 0)).toString()
            } catch (e: Exception) {
              sbn.packageName
            }
          }
          // Sale and promo apps often draw their notification with a custom layout and leave the plain
          // title and text empty. Show those too (app name + "Tap to open") instead of dropping them.
          val blank = title.isNullOrBlank() && text.isNullOrBlank()
          if (blank && sbn.notification.contentIntent == null && sbn.notification.contentView == null &&
            sbn.notification.bigContentView == null
          ) return@mapNotNull null
          mapOf<String, Any?>(
            "key" to sbn.key,
            "packageName" to sbn.packageName,
            "appLabel" to label,
            "title" to (if (blank) label else (title ?: "")),
            "text" to (if (blank) "Tap to open" else (text ?: "")),
            "postTime" to sbn.postTime.toDouble(),
            "clearable" to sbn.isClearable,
            "silent" to isSilent(sbn),
            // For Live Alerts: ongoing things with a clock, a progress bar or a short text.
            "ongoing" to (sbn.notification.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_FOREGROUND_SERVICE) != 0),
            "category" to sbn.notification.category,
            // Asked for by the app, or (Android 16+) granted by the system as a Live Update.
            "promoted" to (extras.getBoolean("android.requestPromotedOngoing", false) ||
              sbn.notification.flags and 0x00040000 != 0),
            "when" to sbn.notification.`when`.toDouble(),
            "chrono" to extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER, false),
            "countDown" to extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN, false),
            "shortText" to extras.getCharSequence("android.shortCriticalText")?.toString(),
            "actions" to (if (light) emptyList() else actionsOf(sbn.notification)),
            "picture" to (if (light) null else pictureOf(context, sbn)),
            "avatar" to (if (light) null else avatarOf(context, sbn)),
            "progress" to progressOf(extras),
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
