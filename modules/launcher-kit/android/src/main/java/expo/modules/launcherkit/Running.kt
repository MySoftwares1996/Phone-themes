package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.media.MediaMetadata
import android.media.MediaRouter2
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.widget.Chronometer
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.annotation.RequiresApi
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs

/**
 * What runs on the phone, for the pill round the camera, and whose notifications wait, for the icons beside the time.
 * All of it is read from the apps' own notifications and players as Android hands them over, on a thread of its own;
 * nothing is kept once it is gone, and nothing leaves the phone. Needs the "Notification access" the person gives.
 */
internal class Running(private val context: Context, private val told: Told) {
  /** Both are called on the main thread. */
  interface Told {
    /** Everything that runs now, the oldest first. [quiet]: it ran before anyone looked. */
    fun running(acts: List<Act>, quiet: Boolean)
    /** The icons of the apps with a notification, the newest first, and how many notifications that are. */
    fun waiting(icons: List<Pic>, many: Int)
  }

  /** One notification, as far as the bar needs it. */
  private class Note(
    val app: String,
    val ongoing: Boolean,
    /** Android would show an icon for it too. */
    val seen: Boolean,
    val at: Long,
    /** Only the head of a group: what is in it comes by itself. */
    val head: Boolean,
    val media: Boolean,
    val cover: Bitmap?,
    val icon: Pic?,
    val act: Act?,
    /** When what it tells of began, by the time since the phone was started. */
    val since: Long,
  )

  /**
   * The times written in a notification ("04:59"), in seconds, and when they were written. Many clocks write a new one
   * every second in place of a clock that Android counts: two in a row tell that it runs, and which way. One that never
   * went on is no clock: it is the time an alarm rings.
   */
  private class Written(
    val at: Long,
    val times: List<Long>,
    /** The clock they come to, by the time since the phone was started, or 0 while they stand still. */
    val clock: Long = 0,
    val down: Boolean = false,
    /** Which of the times it is, or -1 as long as none of them went on; and how long until the next one is written. */
    val which: Int = -1,
    val every: Long = 0,
  )

  private val main = Handler(Looper.getMainLooper())
  private var thread: HandlerThread? = null
  private var worker: Handler? = null
  private val notes = LinkedHashMap<String, Note>()
  private val written = HashMap<String, Written>()
  private val pm = context.packageManager
  private val sessions = context.getSystemService(MediaSessionManager::class.java)
  private val listener = ComponentName(context, NotificationCenterService::class.java)
  private val density = context.resources.displayMetrics.density
  /** Sharp on the open card, and beside the time. */
  private val bigSize = (44 * density).toInt().coerceIn(88, 200)
  private val smallSize = (18 * density).toInt().coerceIn(32, 80)
  private var quiet = true

  fun start() {
    if (thread != null) return
    current = this
    quiet = true
    // A look that was still to come went with the thread before: without this none would ever come again.
    due = Long.MAX_VALUE
    thread = HandlerThread("PhoneThemesRunning", Process.THREAD_PRIORITY_DEFAULT + Process.THREAD_PRIORITY_LESS_FAVORABLE).also {
      it.start()
      worker = Handler(it.looper)
    }
    read()
  }

  fun stop() {
    if (current === this) current = null
    val old = worker
    worker = null
    old?.removeCallbacksAndMessages(null)
    old?.post(::leavePlayers)
    thread?.quitSafely()
    thread = null
    main.post {
      told.running(emptyList(), true)
      told.waiting(emptyList(), 0)
    }
  }

  private fun later(what: () -> Unit) {
    worker?.post { runCatching(what).onFailure { Log.w(TAG, "Pill: ${it.javaClass.simpleName} ${it.message}") } }
  }

  /** Something of the launcher's own that stands in the pill has changed. */
  fun anew() = later { soon(0) }

  /** Everything there is, afresh: at the start, when Android gives access again, and as the phone is woken. */
  fun read() = later {
    val service = NotificationCenterService.instance
    val all = runCatching { service?.activeNotifications }.getOrNull()
    if (service == null || all == null) {
      notes.clear()
      written.clear()
      if (NotificationCenterService.hasAccess(context)) NotificationCenterService.rebindIfNeeded(context)
    } else {
      val there = all.associateBy { it.key }
      notes.keys.retainAll(there.keys)
      written.keys.retainAll(there.keys)
      there.values.sortedBy { it.postTime }.forEach(::take)
    }
    watchPlayers()
    soon()
  }

  fun posted(sbn: StatusBarNotification) = later {
    take(sbn)
    soon()
  }

  fun removed(sbn: StatusBarNotification) = later {
    notes.remove(sbn.key)?.let { if (it.act?.timed == true) ClockWatch.dropped(it.app) }
    if (recorder(sbn.packageName)) PhoneRecorder.ended()
    written.remove(sbn.key)
    soon()
  }

  // ---- Notifications ----

  private fun take(sbn: StatusBarNotification) {
    val before = notes[sbn.key]
    val weight = weight(sbn.key)
    val media = isMedia(sbn.notification)
    val app = nameOf(sbn)
    val seen = weight > NotificationManager.IMPORTANCE_MIN
    // A timer is wanted in the pill also where the clock keeps it out of the status bar.
    val clock = isClock(sbn)
    unread = ""
    val alarm = Ringing.isIt(sbn)
    val act = if ((seen || alarm || (clock && weight == NotificationManager.IMPORTANCE_MIN)) && !media) runCatching { actOf(sbn, app, weight) }
      .onFailure { Log.w(TAG, "Pill: ${sbn.packageName} not read (${it.javaClass.simpleName})") }.getOrNull()?.takeIf { seen || it.timed || it.alarm } else null
    if (clock) tellOfClock(sbn, act)
    if (clock && act?.timed == true && !act.alarm) ClockWatch.adopts(act)
    else if (before?.act?.timed == true) ClockWatch.dropped(app)
    // The same thing goes on: it does not begin anew with every word its app changes.
    val since = before?.takeIf { it.act?.id == act?.id }?.since ?: SystemClock.elapsedRealtime()
    notes[sbn.key] = Note(
      app, sbn.isOngoing, seen && (sbn.packageName != context.packageName || !sbn.isOngoing), sbn.postTime,
      sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0, media,
      if (media) runCatching { pictureOf(sbn.notification) }.getOrNull() else null,
      if (seen) pic(AppIcons.of(context, app, sbn.notification, smallSize)) else null, act, since,
    )
  }

  private fun weight(key: String): Int {
    val rank = NotificationListenerService.Ranking()
    val service = NotificationCenterService.instance ?: return NotificationManager.IMPORTANCE_DEFAULT
    return runCatching { if (service.currentRanking.getRanking(key, rank)) (if (Build.VERSION.SDK_INT >= 28 && rank.isSuspended) 0 else rank.importance) else null }
      .getOrNull() ?: NotificationManager.IMPORTANCE_DEFAULT
  }

  private fun isMedia(n: Notification) =
    n.extras.containsKey(Notification.EXTRA_MEDIA_SESSION) || n.extras.getString(Notification.EXTRA_TEMPLATE).orEmpty().contains("MediaStyle") ||
      n.category == Notification.CATEGORY_TRANSPORT

  /** The Dialer is an app of its own to the person, though it is part of this package. */
  private fun nameOf(sbn: StatusBarNotification): String {
    if (sbn.packageName != context.packageName) return Copies.idOf(context, sbn.packageName, sbn.user)
    val n = sbn.notification
    val channel = channelOf(n)
    OwnApps.ofChannel(channel)?.let { return it }
    val calls = n.category == Notification.CATEGORY_CALL || n.category == "missed_call" || channel.contains("call")
    return if (calls) RecentsOverride.DIALER else sbn.packageName
  }

  /**
   * A clock, a stopwatch or a recorder. Not all of them say that theirs goes on (Google's Clock does not), and only
   * these are believed without it: an offer that ends in ten minutes counts down as well.
   */
  private fun isClock(sbn: StatusBarNotification) = CLOCKS.containsMatchIn(sbn.packageName) || sbn.notification.category in CLOCK_KINDS

  private val toldOf = HashMap<String, Long>()

  /** For the problem report, as every maker's clock is another: how its notification is made. No word of it is kept. */
  private fun tellOfClock(sbn: StatusBarNotification, act: Act?) {
    val n = sbn.notification
    @Suppress("DEPRECATION")
    val own = listOfNotNull("small".takeIf { n.contentView != null }, "big".takeIf { n.bigContentView != null })
    val made = "Pill: ${sbn.packageName} ${if (act == null) "is no timer" else if (act.held >= 0) "stands" else if (act.clock != 0L) "runs" else "is on"}, flags ${n.flags.toString(16)}, " +
      "${n.category ?: "no kind"}, ${n.extras.getString(Notification.EXTRA_TEMPLATE).orEmpty().substringAfterLast('$').ifEmpty { "plain" }}, own pages $own$unread"
    // Again now and then while it runs: the phone's log does not go back far.
    val at = SystemClock.elapsedRealtime()
    if (toldOf.size > 30 || at - (toldOf[made] ?: -TELL_MS) < TELL_MS) return
    toldOf[made] = at
    Log.w(TAG, made)
  }

  private fun channelOf(n: Notification) = if (Build.VERSION.SDK_INT >= 26) n.channelId.orEmpty() else ""

  private fun line(extras: Bundle, vararg keys: String) =
    keys.firstNotNullOfOrNull { key -> extras.getCharSequence(key)?.toString()?.replace(SPACES, " ")?.trim()?.takeIf { it.isNotEmpty() } }.orEmpty()

  /** The running thing a notification tells of; null for every other one. */
  private fun actOf(sbn: StatusBarNotification, app: String, weight: Int): Act? {
    val n = sbn.notification
    val x = n.extras
    val clock = isClock(sbn)
    // The head of a group only repeats what is in it; some clocks have nothing but the head.
    val head = n.flags and Notification.FLAG_GROUP_SUMMARY != 0
    if (head && !clock) return null
    val own = sbn.packageName == context.packageName
    val channel = channelOf(n)
    val ongoing = sbn.isOngoing || n.flags and Notification.FLAG_FOREGROUND_SERVICE != 0
    val callType = x.getInt("android.callType", 0)
    val call = callType == CALL_GOES_ON || (callType == 0 && n.category == Notification.CATEGORY_CALL && ongoing)
    // It rings, and is not answered yet: the phone app's own once its screen was left, another app's after its banner had time.
    val rings = if (own) x.getBoolean("pt.ringing") && (x.getBoolean("pt.left") || CallFlight.lands) else callType == CALL_RINGS
    if (own && (call || x.getBoolean("pt.ringing"))) CallFlight.tells(x.getBoolean("pt.ringing"))
    if (callType != 0 && !call && !rings) return null
    if (call && !rings && (x.getBoolean("pt.ringing") || x.getBoolean("pt.screenShowing") && !CallFlight.lands || (callType == 0 && n.fullScreenIntent != null))) return null
    val recording = own && channel in RECORDINGS
    val talk = call || rings
    val alarm = !talk && Ringing.isIt(sbn)
    if (own && !talk && !recording) return null

    val live = Build.VERSION.SDK_INT >= 36 && ongoing && (n.flags and Notification.FLAG_PROMOTED_ONGOING != 0 || x.getBoolean("android.requestPromotedOngoing"))
    val a = Act("")
    a.app = app
    a.call = talk
    a.rings = rings
    a.alarm = alarm
    if (rings || alarm) a.value = "Ringing"
    a.title = line(x, Notification.EXTRA_TITLE, Notification.EXTRA_TITLE_BIG)
    a.text = line(x, Notification.EXTRA_TEXT, Notification.EXTRA_BIG_TEXT, Notification.EXTRA_SUB_TEXT)
    if (Build.VERSION.SDK_INT >= 36 && ongoing) Newest.read(context, n, a)

    // A clock Android counts by itself. That of an alarm says how long it has been ringing at most: that it rings is what counts.
    if (!a.timed && !rings && !alarm && (ongoing || clock) && x.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER) && n.`when` > 0) {
      a.clock = SystemClock.elapsedRealtime() + n.`when` - System.currentTimeMillis()
      a.down = x.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN)
    }
    if (a.part < 0 && !a.busy) {
      val most = x.getInt(Notification.EXTRA_PROGRESS_MAX, 0)
      val at = x.getInt(Notification.EXTRA_PROGRESS, 0)
      if (x.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE)) a.busy = ongoing
      else if (most > 0 && at in 0 until most) a.part = at / most.toFloat()
    }
    // Drawn by the app itself: its clock, its bar and its words are in its own little page.
    val drawn = if (!rings && !alarm && (ongoing || clock) && !a.timed && a.part < 0) drawn(sbn) else null
    if (drawn != null) {
      if (drawn.clock != 0L) {
        a.down = drawn.down
        if (drawn.goes) a.clock = drawn.clock
        else {
          val then = SystemClock.elapsedRealtime() - max0(System.currentTimeMillis() - sbn.postTime)
          a.held = max0(if (drawn.down) drawn.clock - then else then - drawn.clock)
        }
      }
      if (drawn.part >= 0) a.part = drawn.part
      if (a.title.isEmpty()) a.title = drawn.words.getOrNull(0).orEmpty()
      if (a.text.isEmpty()) a.text = drawn.words.firstOrNull { it != a.title }.orEmpty()
    }
    val said = (listOf(a.title, a.text, line(x, Notification.EXTRA_BIG_TEXT), line(x, Notification.EXTRA_SUB_TEXT), line(x, Notification.EXTRA_INFO_TEXT)) + drawn?.words.orEmpty())
      .filter { it.isNotEmpty() }.distinct()
    val all = said.joinToString(" \n")
    val guides = ongoing && n.category == Notification.CATEGORY_NAVIGATION
    // The score is what counts in a match, not how long it has been played, and on the way how long it still takes.
    val other = guides || PLAYED.containsMatchIn(all) || ON_THE_WAY.containsMatchIn(all)
    if (!a.timed && !talk && !alarm && (clock || (ongoing && a.part < 0 && !other))) read(sbn, said, a)
    if (head && !a.timed) return null
    // How many steps were walked today is no load that will be done.
    if (!a.timed && a.steps == 0 && !live && a.part >= 0 && STEPS_WALKED.containsMatchIn(all)) return null

    if (a.value.isEmpty() && !a.timed && !talk && ongoing && (a.part < 0 || a.steps > 0)) a.value = valueIn(said, all, guides || live || a.steps > 0)
    val kind = ongoing && (guides || n.category in KINDS || (clock && TIMERS.containsMatchIn(all)))
    if (!(talk || alarm || recording || a.timed || a.part >= 0 || a.busy || a.value.isNotEmpty() || live || kind)) return null

    a.kind = when {
      talk -> "calls"
      recording || alarm || a.timed -> "timers"
      guides -> "directions"
      a.steps == 0 && !live && (a.part >= 0 || a.busy) -> "downloads"
      else -> "live"
    }
    // One of each kind for an app: ten downloads are one ring.
    a.id = app + when {
      recording -> "/recording"
      talk -> "/call"
      alarm -> "/alarm"
      a.timed -> if (a.down) "/timer" else "/clock"
      else -> ""
    }
    // "200 m" is what the pill says already: what is to be done there is the title then.
    if (a.value.isNotEmpty() && a.title.equals(a.value, true)) {
      a.title = a.text
      a.text = line(x, Notification.EXTRA_SUB_TEXT, Notification.EXTRA_BIG_TEXT).takeIf { it != a.title }.orEmpty()
    }
    // "“Screen recording” is running in the background": there is room for what it is, not for the whole sentence.
    RUNS.find(a.title)?.let { a.title = it.groupValues[1].trim() }
    if (a.title.isEmpty()) a.title = label(app)
    if (a.text == a.title) a.text = ""

    val arrow = if (guides) runCatching { pictureOf(n) }.getOrNull() else null
    a.icon = when {
      arrow != null -> Pic(AppIcons.sign(arrow, bigSize, n.color))
      recording -> pic(AppIcons.recording(bigSize, RED))
      own && talk -> CallFlight.face(a.title, rings) ?: pic(AppIcons.of(context, app, n, bigSize))
      else -> pic(AppIcons.of(context, app, n, bigSize))
    }
    a.colour = if (recording) AppIcons.onBlack(RED) else if (rings) GREEN else colourOf(app, n)
    if (a.steps > 0 && a.who == null) a.who = n.smallIcon?.loadDrawable(context)?.takeIf { AppIcons.look(it).kind == AppIcons.Kind.SHAPE }?.let { Pic(AppIcons.silhouette(it, (17 * density).toInt())) }
    a.keys = if (recording && channel == "screen-recording") listOf(Act.Key("Stop", true) { ScreenRecordService.stop(context) })
    else if (rings) ringKeys(n) else if (alarm) alarmKeys(sbn) else keysOf(n, call).ifEmpty { if (ongoing && recorder(sbn.packageName)) recorderKeys(sbn, a) else emptyList() }
    // A tap on the launcher's own recording stops it: only its button may.
    a.open = if (recording) null else ({ open(n, Copies.idOf(context, sbn.packageName, sbn.user)) })
    a.leads = n.contentIntent == null || Build.VERSION.SDK_INT < 31 || n.contentIntent.isActivity
    return a
  }

  private fun max0(v: Long) = v.coerceAtLeast(0)

  /** A clock whose app writes the time itself, over and over. */
  private fun read(sbn: StatusBarNotification, said: List<String>, a: Act) {
    val times = said.flatMap { one ->
      TIME.findAll(one).map { t -> (t.groupValues[1].toLongOrNull() ?: 0) * 3600 + t.groupValues[2].toLong() * 60 + t.groupValues[3].toLong() }.toList()
    }
    if (times.isEmpty()) {
      written.remove(sbn.key)
      return
    }
    val at = SystemClock.elapsedRealtime() - max0(System.currentTimeMillis() - sbn.postTime)
    val before = written[sbn.key]
    val now = when {
      before == null || before.times.size != times.size -> Written(at, times)
      // Read once more, or only its buttons are new.
      at - before.at < 400 && before.times == times -> before
      else -> step(before, at, times)
    }
    written[sbn.key] = now
    if (now.which < 0) return
    a.down = now.down
    // It would have written the next one long ago: it was stopped.
    if (now.clock == 0L || SystemClock.elapsedRealtime() - now.at > stale(now.every)) a.held = times[now.which] * 1000
    else {
      a.clock = now.clock
      a.written = now.every
      a.told = now.at
    }
    // The card shows the time large: it is not said a second time.
    fun bare(words: String) = words.isNotEmpty() && TIME.replace(words, "").isBlank()
    if (bare(a.text)) a.text = ""
    if (bare(a.title)) {
      a.title = a.text
      a.text = ""
    }
  }

  private fun stale(every: Long) = every * 2 + 500

  /** Whether one of the times went on as the time itself did; the one that did so before is asked first. */
  private fun step(before: Written, at: Long, times: List<Long>): Written {
    val passed = at - before.at
    val still = Written(at, times, 0, before.down, before.which)
    if (passed !in 0..MINUTE_MS + 5000) return still
    val which = (listOf(before.which) + times.indices).firstOrNull { i ->
      if (i < 0) return@firstOrNull false
      val went = abs(times[i] - before.times[i]) * 1000
      went > 0 && abs(went - passed) <= 1400
    } ?: return still
    val down = times[which] < before.times[which]
    // A little ahead when it counts up, so that it never falls back to the second before.
    val clock = if (down) at + times[which] * 1000 else at - times[which] * 1000 - 300
    val steady = before.clock != 0L && before.down == down && before.which == which && abs(clock - before.clock) < 700
    return Written(at, times, if (steady) before.clock else clock, down, which, passed.coerceAtLeast(1000))
  }

  /** The few words that say how far it is: a time, a way, a score. [sure]: it is known to run. */
  private fun valueIn(said: List<String>, all: String, sure: Boolean): String {
    if (!sure && !ON_THE_WAY.containsMatchIn(all) && !PLAYED.containsMatchIn(all)) return ""
    if (PLAYED.containsMatchIn(all)) CRICKET.find(all)?.let { return it.groupValues[1] + "/" + it.groupValues[2] }
    if (PLAYED.containsMatchIn(all) && !ON_THE_WAY.containsMatchIn(all)) GOALS.find(all)?.let { return it.groupValues[1] + "–" + it.groupValues[2] }
    if (!sure && !ON_THE_WAY.containsMatchIn(all)) return ""
    // The way to the next turn stands in the title; how long it all takes, further down.
    for (one in said) {
      WAY.find(one)?.let { return it.groupValues[1] + " " + it.groupValues[2].lowercase(Locale.ROOT) }
      HOURS.find(one)?.let { return it.groupValues[1] + " h" + (it.groupValues[2].takeIf(String::isNotEmpty)?.let { m -> " $m" } ?: "") }
      MINUTES.find(one)?.let { return it.groupValues[1].replace(SPACES, "") + " min" }
    }
    return ""
  }

  /** What an app has drawn itself. */
  private class Drawn(val clock: Long, val down: Boolean, val goes: Boolean, val part: Float, val words: List<String>)

  /** Why an app's own page could not be read, for the problem report. */
  private var unread = ""

  private fun drawn(sbn: StatusBarNotification): Drawn? {
    val n = sbn.notification
    @Suppress("DEPRECATION")
    val pages = listOfNotNull(n.bigContentView, n.contentView)
    for (page in pages) {
      val root = runCatching { page.apply(context, FrameLayout(context)) }.onFailure { unread = " not read: ${it.javaClass.simpleName}" }.getOrNull() ?: continue
      var clock: Chronometer? = null
      var bar: ProgressBar? = null
      val words = mutableListOf<Pair<Float, String>>()
      fun look(v: View) {
        if (v.visibility != View.VISIBLE) return
        when (v) {
          is Chronometer -> if (clock == null) clock = v
          is TextView -> v.text?.toString()?.replace(SPACES, " ")?.trim()?.takeIf { it.isNotEmpty() }?.let { words.add(v.textSize to it) }
          is ProgressBar -> if (bar == null && !v.isIndeterminate && v.max > 0 && v.progress in 0 until v.max) bar = v
          is ViewGroup -> for (i in 0 until v.childCount) look(v.getChildAt(i))
        }
      }
      look(root)
      if (clock == null && bar == null && words.isEmpty()) continue
      // The largest is what it is about.
      val sorted = words.sortedByDescending { it.first }.map { it.second }.distinct()
      return Drawn(clock?.base ?: 0, clock?.isCountDown == true, clock?.let(::goes) != false, bar?.let { it.progress / it.max.toFloat() } ?: -1f, sorted)
    }
    return null
  }

  /** Whether that clock counts or stands still, which Android keeps to itself; taken as counting where it can't be read. */
  private fun goes(clock: Chronometer) = runCatching {
    Chronometer::class.java.getDeclaredField("mStarted").run {
      isAccessible = true
      getBoolean(clock)
    }
  }.getOrDefault(true)

  // ---- Its looks ----

  /** The same picture for the same icon: another one would come in anew each time its app says something. */
  private val pics = object : LinkedHashMap<Bitmap, Pic>(32, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Bitmap, Pic>?) = size > 60
  }
  private val colours = HashMap<String, Int>()

  private fun pic(of: Bitmap) = pics.getOrPut(of) { Pic(of) }

  private fun colourOf(app: String, n: Notification): Int {
    val hsv = FloatArray(3)
    if (n.color != Notification.COLOR_DEFAULT) Color.colorToHSV(n.color, hsv)
    if (hsv[1] > 0.25f) return AppIcons.onBlack(n.color)
    return colours.getOrPut(app) { AppIcons.onBlack((if (AppIcons.isKnown(context, app)) AppIcons.of(context, app, smallSize) else null)?.let(AppIcons::vivid) ?: Color.WHITE) }
  }

  private fun pictureOf(n: Notification): Bitmap? {
    val icon = n.getLargeIcon()?.loadDrawable(context) ?: return null
    return (icon as? android.graphics.drawable.BitmapDrawable)?.bitmap ?: AppIcons.tile(icon, bigSize)
  }

  private fun label(app: String) = if (app == RecentsOverride.DIALER) "Phone" else if (app == OwnApps.MESSAGES) "Messages" else
    runCatching { pm.getApplicationLabel(pm.getApplicationInfo(Copies.packageOf(app), 0)).toString() }.getOrDefault("")

  // ---- Its buttons ----

  private fun keysOf(n: Notification, call: Boolean): List<Act.Key> {
    @Suppress("DEPRECATION")
    val hangUp = if (call) n.extras.getParcelable<PendingIntent>("android.hangUpIntent") else null
    val all = n.actions.orEmpty().filter { !it.title.isNullOrBlank() && it.actionIntent != null && it.remoteInputs.isNullOrEmpty() }
    fun ends(a: Notification.Action) = a.actionIntent == hangUp || (call && ENDS.containsMatchIn(a.title))
    if (!call) return all.take(3).map { key(it.title.toString(), false, it.actionIntent) }
    // The end of the call is the last one, and red.
    val end = all.firstOrNull(::ends)?.actionIntent ?: hangUp
    val others = all.filterNot(::ends).take(if (end == null) 3 else 2)
    // The Dialer's own come as "Speaker, Mute"; the one that is used most stands first.
    val sorted = if (n.extras.containsKey("pt.ringing")) others.reversed() else others
    return sorted.map { key(it.title.toString(), false, it.actionIntent) } + listOfNotNull(end?.let { key("End", true, it) })
  }

  /** Decline and Answer, whatever the phone's language: where the app says which is which, that is believed. */
  @Suppress("DEPRECATION")
  private fun ringKeys(n: Notification): List<Act.Key> {
    val all = n.actions.orEmpty().filter { !it.title.isNullOrBlank() && it.actionIntent != null && it.remoteInputs.isNullOrEmpty() }
    val no = n.extras.getParcelable<PendingIntent>("android.declineIntent") ?: all.firstOrNull { DECLINES.containsMatchIn(it.title) }?.actionIntent
    val yes = n.extras.getParcelable<PendingIntent>("android.answerIntent") ?: all.firstOrNull { ANSWERS.containsMatchIn(it.title) }?.actionIntent
    return listOfNotNull(no?.let { key("Decline", true, it) }, yes?.let { Act.Key("Answer", green = true) { send(it) } })
  }

  /** Snooze, and at the end the one that stops it, red. */
  private fun alarmKeys(sbn: StatusBarNotification): List<Act.Key> {
    val all = sbn.notification.actions.orEmpty().filter { !it.title.isNullOrBlank() && it.actionIntent != null && it.remoteInputs.isNullOrEmpty() }
    val end = all.firstOrNull { Ringing.ENDS.containsMatchIn(it.title) }
    val stop = end?.let { key(it.title.toString(), true, it.actionIntent) }
      // A reminder sounds as long as its notification is there.
      ?: if (sbn.isClearable) Act.Key("Stop", true) { NotificationCenterService.dismiss(sbn.key) } else null
    return all.filter { it !== end }.take(2).map { key(it.title.toString(), false, it.actionIntent) } + listOfNotNull(stop)
  }

  /** An alarm sounds, and no notification says whose it is. */
  private fun unseenAlarm(): Act {
    val app = Ringing.clock(context)
    val a = Act("$app/alarm")
    a.app = app
    a.kind = "timers"
    a.alarm = true
    a.value = "Ringing"
    a.title = "An alarm is ringing"
    a.text = "Tap to open the clock"
    if (app.isNotEmpty()) a.icon = tileOf(app)
    a.colour = colours.getOrPut(app) { AppIcons.onBlack((if (app.isNotEmpty() && AppIcons.isKnown(context, app)) AppIcons.of(context, app, smallSize) else null)?.let(AppIcons::vivid) ?: Color.WHITE) }
    a.keys = if (Ringing.mayStop(context)) listOf(Act.Key("Stop", true) {
      OwnScreens.strip?.fold()
      Ringing.stop(context)
    }) else emptyList()
    a.open = {
      OwnScreens.strip?.fold()
      Ringing.open(context)
    }
    a.since = SystemClock.elapsedRealtime()
    return a
  }

  private fun key(words: String, red: Boolean, press: PendingIntent) = Act.Key(words, red) { send(press) }

  /** The phone's own screen recorder. */
  private fun recorder(app: String) = PhoneRecorder.isIt(context, app)

  /** It gives its notification no buttons of its own: Pause, and Stop, which saves the film. */
  private fun recorderKeys(sbn: StatusBarNotification, a: Act): List<Act.Key> {
    val own = context as? AccessibilityService ?: return emptyList()
    val began = a.clock
    if (PhoneRecorder.stopping) {
      // In the place of the time, on the small pill too: it ran on there, and Stop was pressed a second time (the owner's film of 30 Dec).
      a.text = ""
      a.value = "Saving…"
      a.clock = 0L
      a.held = -1L
      // Nothing is to be pressed while it saves: the two buttons stood there and did nothing (the owner's film of 31 Dec).
      return emptyList()
    }
    if (PhoneRecorder.paused) a.text = "Paused"
    // Where the recorder writes its time itself, it stands still by itself.
    if (a.clock != 0L && a.written == 0L) { if (PhoneRecorder.paused) a.held = PhoneRecorder.stands(a.clock) else a.clock += PhoneRecorder.behind }
    // It counts 3, 2, 1 before it films: the time ran to 0:02 meanwhile and then began again (the owner's film of 1 Jan, 10:22 am).
    val early = COUNTS_MS - (SystemClock.elapsedRealtime() - began)
    if (began != 0L && a.written == 0L && !PhoneRecorder.paused && early in 1..COUNTS_MS) {
      a.clock = 0L
      worker?.postDelayed({ read() }, early + 40)
    }
    val runs = { PhoneRecorder.runs(sbn) }
    return listOf(
      Act.Key(if (PhoneRecorder.paused) "Resume" else "Pause") { PhoneRecorder.pause(own, sbn.packageName, sbn.notification, began) { read() } },
      Act.Key("Stop", true) { PhoneRecorder.stop(own, sbn.packageName, sbn.notification, began, runs) { read() } },
    )
  }

  /** [still]: without a movement of the phone's own, as the pill does the moving. */
  private fun send(what: PendingIntent?, still: Boolean = false) {
    // It opens a screen of its own: the card is not to lie over it.
    if (what != null && Build.VERSION.SDK_INT >= 31 && what.isActivity) OwnScreens.strip?.fold()
    runCatching {
      if (Build.VERSION.SDK_INT >= 34) what?.send(context, 0, null, null, null, null, mayOpenScreen(if (still) ActivityOptions.makeCustomAnimation(context, 0, 0) else null)) else what?.send()
    }.onFailure { Log.w(TAG, "Pill: the press failed (${it.javaClass.simpleName})") }
  }

  private fun open(n: Notification, app: String) {
    OwnScreens.strip?.opens(Copies.packageOf(app))
    Copies.opens(app)
    if (n.contentIntent != null) send(n.contentIntent, still = OwnScreens.strip?.grown == true) else launch(app)
  }

  private fun launch(app: String) {
    if (Copies.isOne(app)) runCatching { Copies.start(context, app, null) }
    else runCatching { pm.getLaunchIntentForPackage(app)?.let { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
  }

  // ---- Players ----

  private inner class Player(val c: MediaController) : MediaController.Callback() {
    var state: PlaybackState? = c.playbackState
    var meta: MediaMetadata? = c.metadata
    /** When it was paused, or 0 while it plays; a player that never played in front of us does not count. */
    var pausedAt = 0L
    var played = on
    var since = SystemClock.elapsedRealtime()
    var cover: Bitmap? = null
    var pic: Pic? = null
    var colour = Color.WHITE
    /** When a song came without its cover: the one before stays until the new one had time to follow. */
    var bareSince = 0L

    val on get() = state?.state in PLAYS

    override fun onPlaybackStateChanged(now: PlaybackState?) {
      val was = on
      state = now
      if (on) {
        if (!was && pausedAt != 0L && SystemClock.elapsedRealtime() - pausedAt > PAUSED_MS) since = SystemClock.elapsedRealtime()
        played = true
        pausedAt = 0L
      } else if (was) pausedAt = SystemClock.elapsedRealtime()
      soon(30)
    }

    override fun onMetadataChanged(now: MediaMetadata?) {
      meta = now
      soon(60)
    }

    override fun onSessionDestroyed() {
      players.remove(c.sessionToken)
      runCatching { c.unregisterCallback(this) }
      soon()
    }
  }

  private val players = LinkedHashMap<MediaSession.Token, Player>()
  private var watching = false
  private val changed = MediaSessionManager.OnActiveSessionsChangedListener { list -> follow(list.orEmpty()) }

  private fun watchPlayers() {
    if (NotificationCenterService.instance == null) return leavePlayers()
    runCatching {
      if (!watching) {
        sessions?.addOnActiveSessionsChangedListener(changed, listener, worker)
        watching = true
      }
      follow(sessions?.getActiveSessions(listener).orEmpty())
    }.onFailure { Log.w(TAG, "Pill: no players (${it.javaClass.simpleName})") }
  }

  private fun leavePlayers() {
    if (watching) runCatching { sessions?.removeOnActiveSessionsChangedListener(changed) }
    watching = false
    players.values.forEach { p -> runCatching { p.c.unregisterCallback(p) } }
    players.clear()
  }

  private fun follow(list: List<MediaController>) {
    val there = list.map { it.sessionToken }.toSet()
    players.keys.filter { it !in there }.forEach { token -> players.remove(token)?.let { p -> runCatching { p.c.unregisterCallback(p) } } }
    for (c in list) {
      if (c.packageName == context.packageName || players.containsKey(c.sessionToken)) continue
      val p = Player(c)
      runCatching { c.registerCallback(p, worker!!) }
      players[c.sessionToken] = p
    }
    soon(30)
  }

  /** The song that is on; one that was paused stays for a few minutes. */
  private fun music(): Act? {
    val now = SystemClock.elapsedRealtime()
    val p = players.values.firstOrNull { it.on && it.meta != null }
      ?: players.values.filter { it.played && it.meta != null && it.pausedAt != 0L && now - it.pausedAt < PAUSED_MS }.maxByOrNull { it.pausedAt }
      ?: return null
    val meta = p.meta ?: return null
    val state = p.state ?: return null
    val app = p.c.packageName
    val title = meta.text(MediaMetadata.METADATA_KEY_TITLE, MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
    if (title.isEmpty() && meta.text(MediaMetadata.METADATA_KEY_ARTIST).isEmpty()) return null
    if (!p.on) again(PAUSED_MS - (now - p.pausedAt) + 50)

    val cover = meta.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: meta.getBitmap(MediaMetadata.METADATA_KEY_ART)
      ?: meta.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON) ?: notes.values.lastOrNull { it.media && Copies.packageOf(it.app) == app }?.cover
    if (cover == null && p.pic != null && p.cover != null && p.bareSince == 0L) {
      p.bareSince = now
      again(COVER_MS)
    }
    if (cover != null || p.pic == null || (p.bareSince != 0L && now - p.bareSince >= COVER_MS)) {
      val same = cover === p.cover || (cover != null && p.cover?.let { it.sameAs(cover) } == true)
      if (p.pic == null || !same) {
        val square = cover?.let { AppIcons.square(it, (64 * density).toInt().coerceIn(96, 256)) }
        p.pic = square?.let(::Pic) ?: tileOf(app)
        p.colour = square?.let { AppIcons.onBlack(AppIcons.vivid(it)) } ?: colours.getOrPut(app) { AppIcons.onBlack(AppIcons.of(context, app, smallSize)?.let(AppIcons::vivid) ?: Color.WHITE) }
        p.cover = cover
      }
      p.bareSince = 0L
    }

    val a = Act("music/$app")
    a.app = app
    a.kind = "music"
    a.title = title.ifEmpty { label(app) }
    a.text = meta.text(MediaMetadata.METADATA_KEY_ARTIST, MediaMetadata.METADATA_KEY_ALBUM_ARTIST, MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
    a.icon = p.pic
    a.badge = tileOf(app)
    a.colour = p.colour
    val t = p.c.transportControls
    val can = state.actions
    val long = meta.getLong(MediaMetadata.METADATA_KEY_DURATION).coerceAtLeast(0)
    val goes = state.state == PlaybackState.STATE_PLAYING
    a.song = Act.Song(
      p.on, max0(state.position), state.lastPositionUpdateTime.takeIf { it > 0 } ?: now,
      if (goes) (state.playbackSpeed.takeIf { it > 0f } ?: 1f) else 0f, long,
      if (can and PlaybackState.ACTION_SEEK_TO != 0L) ({ at: Long -> t.seekTo(at) }) else null,
    )
    a.open = {
      val screen = p.c.sessionActivity
      if (screen != null) send(screen) else launch(app)
    }
    fun may(what: Long) = can == 0L || can and what != 0L
    a.keys = listOf(
      Act.Key("Open the app") {
        OwnScreens.strip?.fold()
        a.open?.invoke()
      },
      Act.Key("Previous", faint = !may(PlaybackState.ACTION_SKIP_TO_PREVIOUS)) { t.skipToPrevious() },
      Act.Key(if (p.on) "Pause" else "Play") { if (p.on) t.pause() else t.play() },
      Act.Key("Next", faint = !may(PlaybackState.ACTION_SKIP_TO_NEXT)) { t.skipToNext() },
      Act.Key("Play on") { output(app) },
    )
    a.since = p.since
    return a
  }

  private fun tileOf(app: String) = pic(AppIcons.player(context, app, bigSize))

  private fun MediaMetadata.text(vararg keys: String) =
    keys.firstNotNullOfOrNull { getText(it)?.toString()?.trim()?.takeIf { t -> t.isNotEmpty() } }.orEmpty()

  /** Android's own list of where the sound can go. */
  private fun output(app: String) {
    OwnScreens.strip?.fold()
    // The way Android's own media library asks for it: with the name of the app that plays.
    val ask = Intent("com.android.systemui.action.LAUNCH_MEDIA_OUTPUT_DIALOG").setPackage("com.android.systemui").putExtra("package_name", app)
    if (Build.VERSION.SDK_INT >= 31 && runCatching { pm.queryBroadcastReceivers(ask, 0).isNotEmpty() }.getOrDefault(false)) {
      if (runCatching { context.sendBroadcast(ask) }.isSuccess) return
    }
    if (Build.VERSION.SDK_INT >= 34 && runCatching { MediaRouter2.getInstance(context).showSystemOutputSwitcher() }.getOrDefault(false)) return
    val panel = if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_VOLUME else Settings.ACTION_SOUND_SETTINGS
    runCatching { context.startActivity(Intent(panel).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
  }

  // ---- Together ----

  private var due = Long.MAX_VALUE
  private val build = Runnable { runCatching(::build).onFailure { Log.w(TAG, "Pill: ${it.javaClass.simpleName} ${it.message}") } }

  /** Once for the many changes that come together, but never put off for ever. */
  private fun soon(wait: Long = 120) {
    val at = SystemClock.uptimeMillis() + wait
    if (due <= at) return
    due = at
    worker?.removeCallbacks(build)
    worker?.postDelayed(build, wait)
  }

  private fun again(wait: Long) = soon(wait.coerceAtLeast(20))

  private fun build() {
    due = Long.MAX_VALUE
    val now = SystemClock.elapsedRealtime()
    val hidden = hidden()
    val look = look
    val byId = LinkedHashMap<String, Act>()
    for ((_, note) in notes.entries.sortedBy { it.value.since }) {
      val a = note.act ?: continue
      if (a.app in hidden || (!look.shows(a.kind) && !a.alarm)) continue
      a.since = note.since
      // The app writes this clock itself and has stopped doing so: it stands still where it was last seen.
      if (a.written > 0 && a.clock != 0L) {
        val quietFor = now - a.told
        val most = stale(a.written)
        if (quietFor > most) {
          a.held = max0(if (a.down) a.clock - a.told else a.told - a.clock)
          a.clock = 0
        } else again(most - quietFor + 50)
      }
      // A countdown that is over has nothing more to say, and what rings then comes by itself. (A timer missed in the phone's clock stood at 0:00 for good.)
      if (a.down && !a.call && !a.alarm) {
        if (a.held == 0L) continue
        if (a.clock != 0L) {
          val left = a.clock + OVER_MS - now
          if (left <= 0) continue
          again(left + 50)
        }
      }
      // Over again in a moment: not worth a look.
      val wait = when {
        // Another app's banner has it for the first moments, unless the list of recent apps lies over that.
        (a.rings && a.app != RecentsOverride.DIALER) || a.alarm -> if (RecentApps.isUp) 0L else BANNER_MS
        quiet || a.call || a.timed || a.value.isNotEmpty() -> 0L
        a.busy && a.part < 0 -> 2000L
        else -> 400L
      } - (now - note.since)
      if (wait > 0) again(wait) else byId[a.id] = a.also { byId[a.id]?.let { before -> it.since = before.since } }
    }
    if (Ringing.on && Ringing.alone && notes.values.none { it.act?.alarm == true }) unseenAlarm().let { if (it.app !in hidden) byId[it.id] = it }
    val counting = notes.values.filter { it.act?.timed == true }.map { Copies.packageOf(it.app) }.toSet()
    tells = counting
    if (look.shows("timers")) ClockWatch.current()?.let { r ->
      if (r.app in counting || r.app in hidden || Ringing.on && r.down) return@let
      val tile = AppIcons.of(context, r.app, bigSize)
      val a = ClockWatch.act(r, tile?.let(::pic), colours.getOrPut(r.app) { AppIcons.onBlack(tile?.let(AppIcons::vivid) ?: Color.WHITE) }) {
        OwnScreens.strip?.opens(r.app)
        Copies.opens(r.app)
        launch(r.app)
      }
      byId[a.id] = a
      ClockWatch.ends(r)?.let { again(it + 50) }
    }
    val song = if (look.shows("music")) music()?.takeIf { it.app !in hidden } else null
    val apps = byId.values + listOfNotNull(song)
    remember(apps)
    val low = if (look.shows("battery")) LowBattery.act(context, bigSize) else null
    val acts = (apps + listOfNotNull(low)).sortedBy { it.since }

    val shown = byId.keys
    val rest = notes.values.filter { it.seen && it.icon != null && (it.act == null || it.act.id !in shown) && !(it.media && song?.app == Copies.packageOf(it.app)) }
    val waiting = rest.sortedWith(compareBy<Note> { it.ongoing }.thenByDescending { it.at }).distinctBy { it.app }.take(12).mapNotNull { it.icon }
    val many = rest.groupBy { it.app }.values.sumOf { of -> of.count { !it.head }.coerceAtLeast(1) }
    val first = quiet
    quiet = false
    main.post {
      if (current !== this) return@post
      told.running(acts, first)
      told.waiting(waiting, many)
    }
  }

  // ---- What the person does not want in the pill ----

  /** Set on the main thread; followed by a [read]. */
  @Volatile var look = BarLook()

  private val prefs = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val known = LinkedHashSet<String>(prefs.getString(SEEN, null)?.split(',')?.filter { it.isNotEmpty() }.orEmpty())

  /** Whether the calls of this app are to be seen in the pill. */
  fun sees(app: String) = NotificationCenterService.instance != null && look.shows("calls") && app !in hidden()

  /** The clocks with a notification of their own for what they count. */
  @Volatile private var tells: Set<String> = emptySet()
  fun tells(app: String) = app in tells

  private fun hidden() = prefs.getString("setting:pillHidden", null)?.split(',')?.map { it.trim(' ', '"', '[', ']') }?.toSet().orEmpty()

  private fun remember(acts: List<Act>) {
    if (acts.count { known.add(it.app) } > 0) prefs.edit().putString(SEEN, known.toList().takeLast(60).joinToString(",")).apply()
  }

  companion object {
    private const val TAG = "PhoneThemes"
    /** The apps that were in the pill so far: Settings lists them. */
    const val SEEN = "setting:pillSeen"
    private const val CALL_RINGS = 1
    private const val CALL_GOES_ON = 2
    private const val BANNER_MS = 5000L
    private const val OVER_MS = 3000L
    /** So long a recorder counts down before it films, and a little more. */
    private const val COUNTS_MS = 3400L
    private const val PAUSED_MS = 180_000L
    private const val COVER_MS = 900L
    private val RED = Color.rgb(255, 69, 58)
    private val GREEN = Color.rgb(48, 209, 88)
    private val RECORDINGS = setOf("screen-recording", "recording")
    private val PLAYS = setOf(PlaybackState.STATE_PLAYING, PlaybackState.STATE_BUFFERING, PlaybackState.STATE_CONNECTING, PlaybackState.STATE_FAST_FORWARDING,
      PlaybackState.STATE_REWINDING, PlaybackState.STATE_SKIPPING_TO_NEXT, PlaybackState.STATE_SKIPPING_TO_PREVIOUS, PlaybackState.STATE_SKIPPING_TO_QUEUE_ITEM)
    /** Something with one of these goes on, whatever its app says of it. */
    private val KINDS = setOf(Notification.CATEGORY_NAVIGATION, Notification.CATEGORY_PROGRESS, "stopwatch", "workout")

    private const val MINUTE_MS = 60_000L
    private const val TELL_MS = 10 * MINUTE_MS
    private val CLOCKS = Regex("clock|timer|stopwatch|record|voicenote|voicememo", RegexOption.IGNORE_CASE)
    /** Something that goes on and is to be in the pill for as long: hidden for a day, every new one of that app was hidden with it. */
    fun lasts(sbn: StatusBarNotification) = !sbn.isClearable && (LASTS.containsMatchIn(sbn.packageName) ||
      sbn.notification.category in KINDS || sbn.notification.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER))
    private val LASTS = Regex("clock|timer|stopwatch|record|\\bmaps?\\b|navigat|mappls|waze", RegexOption.IGNORE_CASE)
    private val CLOCK_KINDS = setOf(Notification.CATEGORY_ALARM, "stopwatch")
    private val TIMERS = Regex("\\b(timers?|stop ?watch|count ?down|laps?|recording)\\b", RegexOption.IGNORE_CASE)
    /** "4:59" or "1:04:59", but no time of day with its AM or PM. */
    private val TIME = Regex("(?<![\\d:.,])(?:(\\d{1,2}):)?(\\d{1,2}):([0-5]\\d)(?![\\d:])(?!\\s?[ap]\\.?m\\b)", RegexOption.IGNORE_CASE)

    private val SPACES = Regex("\\s+")
    private val ENDS = Regex("\\b(hang ?up|end|end call|leave|disconnect)\\b", RegexOption.IGNORE_CASE)
    private val DECLINES = Regex("\\b(decline|reject|dismiss|ignore|hang ?up)\\b", RegexOption.IGNORE_CASE)
    private val ANSWERS = Regex("\\b(answer|accept|pick ?up)\\b", RegexOption.IGNORE_CASE)
    val RUNS = Regex("^[\"“”'‘’«](.{2,40}?)[\"“”'‘’»] is (?:still )?(?:running|active|recording|in use)\\b.*", RegexOption.IGNORE_CASE)
    private val STEPS_WALKED = Regex("\\bsteps?\\b|\\bkcal\\b|\\bcalories\\b", RegexOption.IGNORE_CASE)
    private val WAY = Regex("(?<![\\d.,])(\\d{1,4}(?:[.,]\\d{1,2})?)\\s?(m|km|mi|ft|yd)\\b(?!\\s?(?:in|/))", RegexOption.IGNORE_CASE)
    private val HOURS = Regex("(?<![\\d.,])(\\d{1,2})\\s?(?:h|hr|hrs|hour|hours)\\b(?:\\s?(\\d{1,2})\\s?(?:m|min|mins|minutes)\\b)?", RegexOption.IGNORE_CASE)
    private val MINUTES = Regex("(?<![\\d.,:])(\\d{1,3}(?:\\s?[-–]\\s?\\d{1,3})?)\\s?(?:min|mins|minute|minutes)\\b", RegexOption.IGNORE_CASE)
    private val CRICKET = Regex("(?<![\\d/])(\\d{1,3})\\s?[/-]\\s?(\\d{1,2})(?![\\d/])")
    private val GOALS = Regex("(?<![\\d:/.-])(\\d{1,2})\\s?[-–:]\\s?(\\d{1,2})(?![\\d:/.-])")
    /** Food, a parcel or a car that is coming. */
    private val ON_THE_WAY = Regex(
      "\\b(arriv\\w*|deliver\\w*|on (?:the|its|his|her|their) way|reach\\w*|pick(?:ed)?[ -]?up|driver|rider|captain|courier|valet|order|ride|trip|eta|drop[ -]?off|out for|preparing)\\b",
      RegexOption.IGNORE_CASE,
    )
    private val PLAYED = Regex("\\b(vs?|need|overs?|ov|runs?|wickets?|innings|inn|goals?|half[ -]?time|full[ -]?time|quarter|penalt\\w*)\\b", RegexOption.IGNORE_CASE)

    /** Told of every notification while the bar is on. */
    @Volatile var current: Running? = null
      private set
  }

  /** What only the newest Androids tell. Apart, so that older ones never look at it. */
  @RequiresApi(36)
  private object Newest {
    fun read(context: Context, n: Notification, a: Act) {
      n.shortCriticalText?.trim()?.takeIf { it.isNotEmpty() }?.let { a.value = it }
      val template = n.extras.getString(Notification.EXTRA_TEMPLATE).orEmpty()
      if (!template.endsWith("ProgressStyle") && !template.endsWith("MetricStyle")) return
      val style = runCatching { Notification.Builder.recoverBuilder(context, n).style }.getOrNull() ?: return
      if (style is Notification.ProgressStyle) way(context, style, a)
      else if (Build.VERSION.SDK_INT >= 37) Metrics.read(style, a)
    }

    private fun way(context: Context, style: Notification.ProgressStyle, a: Act) {
      if (style.isProgressIndeterminate) {
        a.busy = true
        return
      }
      val lengths = style.progressSegments.map { it.length.coerceAtLeast(1) }.ifEmpty { listOf(style.progressMax.coerceAtLeast(1)) }
      val who = style.progressTrackerIcon?.loadDrawable(context)
      val steps = if (lengths.size > 1 || who != null || style.progressPoints.isNotEmpty()) lengths.size else 0
      if (steps == 0) {
        a.part = (style.progress / lengths[0].toFloat()).coerceIn(0f, 1f)
        return
      }
      // The steps are drawn alike, however long each of them is.
      var left = style.progress.coerceAtLeast(0)
      var at = 0f
      for (length in lengths) {
        at += (left / length.toFloat()).coerceIn(0f, 1f)
        left = (left - length).coerceAtLeast(0)
      }
      a.steps = steps.coerceAtMost(6)
      a.part = (at / lengths.size).coerceIn(0f, 1f)
      val px = (18 * context.resources.displayMetrics.density).toInt()
      a.who = who?.let { Pic(AppIcons.plain(it, px)) }
      a.end = style.progressEndIcon?.loadDrawable(context)?.let { Pic(AppIcons.plain(it, px)) }
    }
  }

  @RequiresApi(37)
  private object Metrics {
    fun read(style: Notification.Style, a: Act) {
      val metric = (style as? Notification.MetricStyle)?.let { it.criticalMetric ?: it.metrics.firstOrNull() } ?: return
      when (val v = metric.value) {
        is Notification.Metric.TimeDifference -> {
          a.down = v.isTimer
          val still = v.pausedDuration
          val real = v.zeroElapsedRealtime
          val time = v.zeroTime
          if (still != null) a.held = still.toMillis().coerceAtLeast(0)
          else if (real != null) a.clock = real
          else if (time != null) a.clock = SystemClock.elapsedRealtime() + time.toEpochMilli() - System.currentTimeMillis()
        }
        is Notification.Metric.FixedInt -> a.value = with(v.value.toString(), v.unit)
        is Notification.Metric.FixedFloat -> a.value = with(String.format(Locale.getDefault(), "%.${v.maxFractionDigits.coerceIn(0, 2)}f", v.value), v.unit)
        is Notification.Metric.FixedText -> a.value = with(v.value.toString(), v.unit)
        is Notification.Metric.FixedTime -> a.value = v.value.format(DateTimeFormatter.ofPattern("H:mm"))
        else -> {}
      }
      if (a.text.isEmpty()) a.text = metric.label?.toString().orEmpty()
    }

    private fun with(value: String, unit: CharSequence?) = if (unit.isNullOrBlank()) value else "$value $unit"
  }
}
