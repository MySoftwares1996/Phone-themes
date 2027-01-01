package expo.modules.launcherkit

import android.app.Notification
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.SystemClock
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Base64
import java.io.ByteArrayOutputStream

/**
 * Reads the phone's notifications for the App widget (an app's latest one) and gives the Music widget access to what
 * is playing (Android gives media sessions to notification listeners only). Enabled by the user in "Notification
 * access"; the class keeps its old name, because Android remembers that choice by it.
 */
class NotificationCenterService : NotificationListenerService() {
  override fun onListenerConnected() {
    CrashLog.install(this)
    instance = this
    // What is already showing; anything saved before is skipped.
    noCalls()
    runCatching { activeNotifications }.getOrNull()?.forEach { ControlCenterStore.posted(this, it); calls(it) }
    Ringing.watch(this)
    // Those that were hidden for a day by a swipe, before this version.
    Ringing.bringBack()
    Running.current?.read()
    version++ // the list was empty while we were disconnected: have callers read it again
    changed()
  }

  override fun onListenerDisconnected() {
    if (instance === this) instance = null
    noCalls()
    Ringing.leave()
    version++
    Running.current?.read()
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
    if (sbn != null) calls(sbn)
    // An alarm or call while the lock screen is up: open its full screen, not just a banner.
    sbn?.notification?.fullScreenIntent?.let { LockScreenActivity.current?.fullScreenAlert(it) }
    // The Control Center's history, when the user has turned it on.
    // It says something new: it is there again.
    if (sbn != null) synchronized(led) { led -= sbn.key }
    if (sbn != null) ControlCenterStore.posted(this, sbn)
    if (sbn != null) CallIsland.posted(this, sbn)
    if (sbn != null) Running.current?.posted(sbn)
    if (sbn != null && sbn.packageName != packageName && !sbn.isOngoing) {
      // Important enough to drop a banner from the top.
      val rank = Ranking()
      if (currentRanking.getRanking(sbn.key, rank) && rank.importance >= NotificationManager.IMPORTANCE_HIGH) CallIsland.tuck()
    }
    version++
    changed()
  }

  /** Tapped, swiped away or cleared (1, 2, 3; 10 and 11 from this app's own list): the missed calls have been seen. */
  override fun onNotificationRemoved(sbn: StatusBarNotification?, ranks: RankingMap?, reason: Int) {
    super.onNotificationRemoved(sbn, ranks, reason)
    if (sbn == null || !missed(sbn) || reason !in setOf(1, 2, 3, 10, 11)) return
    val others = runCatching { activeNotifications.any { it.key != sbn.key && missed(it) } }.getOrDefault(false)
    if (!others) OwnScreens.strip?.missedSeen()
  }

  private fun missed(sbn: StatusBarNotification) = sbn.notification.category == "missed_call" &&
    (sbn.packageName == packageName || sbn.packageName == "com.android.server.telecom" ||
      sbn.packageName == runCatching { getSystemService(android.telecom.TelecomManager::class.java)?.defaultDialerPackage }.getOrNull())

  override fun onNotificationRemoved(sbn: StatusBarNotification?) {
    if (sbn != null) noCall(sbn)
    if (sbn != null) CallIsland.removed(this, sbn)
    if (sbn != null) Running.current?.removed(sbn)
    if (sbn != null) DrawnButtons.gone(sbn.key)
    if (sbn != null) letGo(this)
    version++
    changed()
  }

  /** Takes note of a call that rings, or has just been answered. */
  private fun calls(sbn: StatusBarNotification) {
    val x = sbn.notification.extras
    if (x.containsKey("pt.ringing") && sbn.packageName == packageName) {
      ownCallLeft = if (x.getBoolean("pt.ringing")) x.getBoolean("pt.left") else null
      return
    }
    val type = x.getInt("android.callType", 0)
    // One that does not use Android's own look of a call says it by asking for the whole screen.
    val rings = type == Running.CALL_RINGS ||
      (type == 0 && sbn.notification.category == Notification.CATEGORY_CALL && sbn.notification.fullScreenIntent != null && sbn.isOngoing)
    if (rings) ringing.putIfAbsent(sbn.key, SystemClock.elapsedRealtime()) else ringing.remove(sbn.key)
  }

  private fun noCall(sbn: StatusBarNotification) {
    if (sbn.packageName == packageName && sbn.notification.extras.containsKey("pt.ringing")) ownCallLeft = null
    ringing.remove(sbn.key)
  }

  private fun noCalls() {
    ownCallLeft = null
    ringing.clear()
  }

  internal fun changed() {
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

    /** A call of the theme's own phone app rings: whether its page was left for something else. Null: none rings. */
    @Volatile
    var ownCallLeft: Boolean? = null
      private set

    /** Since when the calls of other apps ring, by the keys of their notifications. */
    private val ringing = java.util.concurrent.ConcurrentHashMap<String, Long>()
    /** No call rings longer. An app that forgets its notification is no call. */
    private const val MOST_RING_MS = 120_000L

    /** Somebody is calling. The sound says so only where the phone rings aloud; this knows it on vibrate and on silent too. */
    val callRings get() = ownCallLeft != null || ringing.values.any { SystemClock.elapsedRealtime() - it < MOST_RING_MS }

    /** Bumped whenever a notification arrives or goes, so callers can skip unchanged reads. */
    @Volatile
    var version = 0
      private set

    /** Something about them has changed that no notification tells: an alarm begins to sound, or ends. */
    fun again() {
      version++
      instance?.changed()
    }

    /** Told at once when a notification arrives or goes (the app's screens then read instead of checking on a timer). */
    val listeners = java.util.concurrent.CopyOnWriteArraySet<() -> Unit>()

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

    private fun lastLine(extras: android.os.Bundle): String? {
      val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
      val inbox = lines?.lastOrNull { !it.isNullOrBlank() }?.toString()
      if (inbox != null) return inbox
      @Suppress("DEPRECATION")
      val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
      val last = messages?.lastOrNull() as? android.os.Bundle ?: return null
      return last.getCharSequence("text")?.toString()
    }

    /** The notifications on the phone, newest first: app, title, text and time. Empty while not connected. */
    fun list(context: Context): List<Map<String, Any?>> {
      val service = instance
      if (service == null) {
        rebindIfNeeded(context)
        return emptyList()
      }
      val active = try { service.activeNotifications } catch (e: Exception) { null } ?: return emptyList()
      // A "group summary" is hidden only when its own notifications are shown instead.
      val groupsWithChildren = active
        .filter { it.notification.flags and Notification.FLAG_GROUP_SUMMARY == 0 }
        .map { "${it.user.hashCode()}|${it.packageName}|${it.notification.group}" }
        .toSet()
      val kept = synchronized(led) { led.toSet() }
      val rings = active.filter { Ringing.isIt(it) }.map { it.key }.toSet()
      val unseen = if (rings.isEmpty() && Ringing.on && Ringing.alone) listOf(unseen(context)) else emptyList()
      // A stopwatch or timer that its clock tells nobody of.
      val counts = ClockWatch.card(context) { appLabel(context, it) }?.takeIf { Running.current?.tells(it["packageName"] as String) != true }
      return unseen + listOfNotNull(counts) + active
        .filter { sbn ->
          val n = sbn.notification
          val summaryShown = n.flags and Notification.FLAG_GROUP_SUMMARY != 0 &&
            "${sbn.user.hashCode()}|${sbn.packageName}|${n.group}" in groupsWithChildren
          // The launcher's own too (reminders, missed calls), or its icon sits in the status bar with nothing to show
          // for it. Not the ongoing ones, such as a call or a screen recording.
          !summaryShown && sbn.key !in kept && (sbn.packageName != service.packageName || !sbn.isOngoing)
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
          // Sale and promo apps often draw their notification with a custom layout and leave the plain
          // title and text empty. Show those too (app name + "Tap to open") instead of dropping them.
          val blank = title.isNullOrBlank() && text.isNullOrBlank()
          if (blank && sbn.notification.contentIntent == null && sbn.notification.contentView == null &&
            sbn.notification.bigContentView == null
          ) return@mapNotNull null
          // "“Screen recording” is running in the background": what it is, in place of a sentence that is cut in its middle.
          val runs = if (sbn.isOngoing) Running.RUNS.find(title.orEmpty().trim())?.groupValues?.get(1)?.trim() else null
          val more = if (runs == null) text else if (PhoneRecorder.isIt(context, sbn.packageName)) (if (PhoneRecorder.stopping) "Saving…" else "Recording the screen") else "Running now"
          // Messages and the Phone app are part of this package, and apps of their own.
          val own = if (sbn.packageName == service.packageName && android.os.Build.VERSION.SDK_INT >= 26) OwnApps.ofChannel(sbn.notification.channelId) else null
          mapOf<String, Any?>(
            "key" to sbn.key,
            // A second copy of an app is an app of its own, with its own icon.
            "packageName" to (own ?: Copies.idOf(context, sbn.packageName, sbn.user)),
            // For apps with no home screen icon (Android's own), which the launcher's app list does not name.
            "appName" to if (own != null) OwnApps.label(own) else appLabel(context, sbn.packageName).takeIf { it != sbn.packageName },
            "icon" to signOf(context, sbn),
            "title" to (if (blank) appLabel(context, sbn.packageName) else (runs ?: title ?: "")),
            "text" to (if (blank) "Tap to open" else (more ?: "")),
            "postTime" to sbn.postTime.toDouble(),
            "secret" to isSecret(service, sbn),
            "clearable" to sbn.isClearable,
            "rings" to (sbn.key in rings),
            "actions" to buttons(service, sbn),
          )
        }
        .sortedByDescending { it["postTime"] as Double }
    }

    /** The sending app's own buttons, those it only draws too; "reply" marks one that takes typed text. */
    private fun buttons(service: NotificationCenterService, sbn: StatusBarNotification): List<Map<String, Any>> {
      val told = sbn.notification.actions.orEmpty().mapIndexedNotNull { i, a ->
        val label = a.title?.toString()
        if (label.isNullOrBlank()) null
        else mapOf("index" to i, "title" to label, "reply" to (a.remoteInputs?.any { it.allowFreeFormInput } == true))
      }
      val names = told.map { it["title"].toString().lowercase() }.toSet()
      return told + DrawnButtons.of(service, sbn, ::again).mapIndexedNotNull { i, title ->
        if (title.lowercase() in names) null else mapOf("index" to DrawnButtons.FROM + i, "title" to title, "reply" to false)
      }
    }

    /** An alarm sounds, and nothing on the phone says whose it is. */
    private fun unseen(context: Context): Map<String, Any?> {
      val clock = Ringing.clock(context)
      return mapOf(
        "key" to Ringing.KEY,
        "packageName" to clock,
        "appName" to (if (clock.isEmpty()) "Clock" else appLabel(context, clock)),
        "title" to "An alarm is ringing",
        "text" to "Tap to open the clock",
        "postTime" to System.currentTimeMillis().toDouble(),
        "secret" to false,
        "clearable" to false,
        "rings" to true,
        "actions" to (if (Ringing.mayStop(context)) listOf(mapOf("index" to 0, "title" to "Stop", "reply" to false)) else emptyList()),
      )
    }

    /** Clears it from the phone, as swiping it away in Android's own panel does. */
    fun dismiss(key: String): Boolean {
      val service = instance ?: return false
      if (leads(service, key)) {
        synchronized(led) { led += key }
        service.changed()
        return true
      }
      return runCatching { service.cancelNotification(key) }.isSuccess
    }

    /**
     * Cleared here, but still on the phone: Android takes all of a group away with the one that leads it, and some apps show their
     * newest message as that one. Clearing it took the older ones too (the owner's film of 1 Jan, 10:22 am). It goes with the last of them.
     */
    private val led = HashSet<String>()

    private fun leads(n: StatusBarNotification) = n.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0

    private fun leads(service: NotificationCenterService, key: String) = runCatching {
      val all = service.activeNotifications
      val it = all.firstOrNull { n -> n.key == key }
      it != null && leads(it) && all.any { n -> n.key != key && !leads(n) && n.groupKey == it.groupKey }
    }.getOrDefault(false)

    private fun letGo(service: NotificationCenterService) {
      val due = synchronized(led) { led.toList() }.filter { !leads(service, it) }
      for (key in due) {
        synchronized(led) { led -= key }
        runCatching { service.cancelNotification(key) }
      }
    }

    /** Presses one of the notification's own buttons; [reply] is the typed answer for one that takes text. */
    fun act(context: Context, key: String, index: Int, reply: String): Boolean {
      if (key == Ringing.KEY) return true.also { Ringing.stop(context) }
      if (key == ClockWatch.KEY) return true.also { ClockWatch.hide() }
      val service = instance ?: return false
      val sbn = runCatching { service.activeNotifications.firstOrNull { it.key == key } }.getOrNull() ?: return false
      if (index >= DrawnButtons.FROM) return DrawnButtons.press(context, sbn, index)
      val action = sbn.notification.actions?.getOrNull(index) ?: return false
      val inputs = action.remoteInputs
      val input = inputs?.firstOrNull { it.allowFreeFormInput }
      if (input != null && reply.isBlank()) return false
      return runCatching {
        val fill = Intent()
        if (input != null) {
          val results = android.os.Bundle().apply { putCharSequence(input.resultKey, reply) }
          android.app.RemoteInput.addResultsToIntent(inputs, fill, results)
        }
        if (android.os.Build.VERSION.SDK_INT >= 34) {
          action.actionIntent.send(context, 0, fill, null, null, null, mayOpenScreen())
        } else {
          action.actionIntent.send(context, 0, fill)
        }
      }.isSuccess
    }

    /** Takes it off the phone's list for a while; Android puts it back. */
    fun snooze(key: String, minutes: Int): Boolean {
      val service = instance ?: return false
      if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.O) return false
      // For a day, a recording, a timer or the way somewhere would be missing from the pill the next time too.
      if (minutes >= 24 * 60 && runCatching { service.activeNotifications.any { it.key == key && Running.lasts(it) } }.getOrDefault(false)) return false
      return runCatching { service.snoozeNotification(key, minutes * 60_000L) }.isSuccess
    }

    /** What tapping it would do, or its app when it has no tap of its own; null when there is neither. */
    fun opener(context: Context, key: String): ((Context) -> Unit)? {
      if (key == Ringing.KEY) return { from -> Ringing.open(from) }
      if (key == ClockWatch.KEY) return { from -> ClockWatch.open(from) }
      val service = instance ?: return null
      val sbn = runCatching { service.activeNotifications.firstOrNull { it.key == key } }.getOrNull() ?: return null
      val tap = sbn.notification.contentIntent
      // Messages and the Phone app are part of this package, and apps of their own.
      val own = if (sbn.packageName == service.packageName && android.os.Build.VERSION.SDK_INT >= 26) OwnApps.ofChannel(sbn.notification.channelId) else null
      val id = own ?: Copies.idOf(context, sbn.packageName, sbn.user)
      if (tap == null && !RecentList.door(context, id).first) return null
      return { from ->
        // The app itself, where the notification has no tap of its own, or the one it has is not taken any more.
        val app = { runCatching { RecentList.start(from, id, Launching.soft(true)?.toBundle()) }.onFailure { android.util.Log.w("PhoneThemes", "Notification: its app not opened (${it.javaClass.simpleName})") } }
        runCatching {
          Copies.opens(id)
          if (tap == null) app()
          else if (android.os.Build.VERSION.SDK_INT >= 34) {
            tap.send(from, 0, null, null, null, null, mayOpenScreen(Launching.soft(true)))
          } else {
            tap.send(from, 0, null, null, null, null, Launching.soft(true)?.toBundle())
          }
          if (sbn.notification.flags and Notification.FLAG_AUTO_CANCEL != 0) dismiss(key)
        }.onFailure {
          android.util.Log.w("PhoneThemes", "Notification couldn't open: ${it.javaClass.simpleName}")
          app()
        }
      }
    }

    /** The app, or the person for that kind of notification, asked for it never to show on a lock screen. */
    private fun isSecret(service: NotificationListenerService, sbn: StatusBarNotification): Boolean {
      if (sbn.notification.visibility == Notification.VISIBILITY_SECRET) return true
      if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.O) return false
      return runCatching {
        val ranking = NotificationListenerService.Ranking()
        service.currentRanking.getRanking(sbn.key, ranking) &&
          ranking.channel?.lockscreenVisibility == Notification.VISIBILITY_SECRET
      }.getOrDefault(false)
    }

    /** The picture for the card of an app without an icon on the home screen, the same as beside the time; null for all others. */
    private fun signOf(context: Context, sbn: StatusBarNotification): String? {
      if (AppIcons.isKnown(context, sbn.packageName)) return null
      return runCatching {
        val made = AppIcons.of(context, sbn.packageName, sbn.notification, (42 * context.resources.displayMetrics.density).toInt().coerceIn(84, 168))
        synchronized(signs) {
          signs.getOrPut(made) {
            val out = ByteArrayOutputStream()
            made.compress(Bitmap.CompressFormat.PNG, 100, out)
            "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
          }
        }
      }.getOrNull()
    }
    private val signs = object : LinkedHashMap<Bitmap, String>(16, 0.75f, true) {
      override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Bitmap, String>?) = size > 24
    }

    private fun appLabel(context: Context, packageName: String): String = try {
      val pm = context.packageManager
      pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString()
    } catch (e: Exception) {
      packageName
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
      return mapOf(
        "packageName" to c.packageName,
        "title" to (title ?: ""),
        "artist" to (artist ?: ""),
        "playing" to (state?.state == PlaybackState.STATE_PLAYING),
        "art" to art?.let { coverFor("${c.packageName}|$title|$artist|${it.width}x${it.height}", it) },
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

    /** The cover last encoded. It is asked for every two seconds, and only a new song needs encoding. */
    private var coverOf: String? = null
    private var cover: String = ""

    private fun coverFor(song: String, bitmap: Bitmap): String {
      if (song != coverOf) {
        cover = toDataUri(bitmap)
        coverOf = song
      }
      return cover
    }

    private fun toDataUri(bitmap: Bitmap): String {
      val size = 160
      // The middle square: a wide video picture was squashed into one.
      val side = minOf(bitmap.width, bitmap.height)
      val square = Bitmap.createBitmap(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side)
      val scaled = if (side > size) Bitmap.createScaledBitmap(square, size, size, true) else square
      val out = ByteArrayOutputStream()
      scaled.compress(Bitmap.CompressFormat.JPEG, 85, out)
      return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }
  }
}
