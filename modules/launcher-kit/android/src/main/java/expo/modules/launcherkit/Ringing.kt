package expo.modules.launcherkit

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.AudioPlaybackConfiguration
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.AlarmClock
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import kotlin.math.abs

/**
 * Whether an alarm or a timer rings at this moment, and which notification is its own. Android tells every app what kind of sound
 * is being played, though not by whom: that is worked out from the notifications. One that rings without any notification is
 * told of all the same, so that it can be found and stopped (the owner, 30 Dec: "alarm is ringing but it is not showing").
 */
internal object Ringing {
  private const val TAG = "PhoneThemes"
  /** For the one that is made up where the phone has none. */
  const val KEY = "launcherkit.ringing"
  /** An app that plays its sound over and over stops for a moment in between. */
  private const val PAUSE_MS = 1600L
  /** So long its app may take to put up its notification. */
  private const val ALONE_MS = 1500L
  private const val TOGETHER_MS = 5000L
  private const val STILL_MS = 2500L
  private val CLOCK = Regex("clock|alarm|timer", RegexOption.IGNORE_CASE)
  private val REMINDER = Regex("remind|todo|to_do|task|calendar|habit|routine|medic", RegexOption.IGNORE_CASE)
  private val REMINDS = setOf(Notification.CATEGORY_REMINDER, Notification.CATEGORY_EVENT, Notification.CATEGORY_ALARM)
  private val TALK = setOf(Notification.CATEGORY_CALL, Notification.CATEGORY_TRANSPORT, Notification.CATEGORY_MESSAGE, Notification.CATEGORY_EMAIL, Notification.CATEGORY_SOCIAL)
  val ENDS = Regex("\\b(dismiss|stop|silence|turn off|i.?m up)\\b", RegexOption.IGNORE_CASE)

  private val main = Handler(Looper.getMainLooper())
  private var audio: AudioManager? = null
  private var hears: AudioManager.AudioPlaybackCallback? = null

  /** An alarm sounds. */
  @Volatile var on = false
    private set
  /** It has done so for a moment: a notification would be there by now. */
  @Volatile var alone = false
    private set
  /** When it began, by the clock on the wall. */
  @Volatile private var began = 0L

  fun watch(context: Context) {
    if (hears != null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.applicationContext.getSystemService(AudioManager::class.java) ?: return
    val callback = object : AudioManager.AudioPlaybackCallback() {
      override fun onPlaybackConfigChanged(configs: MutableList<AudioPlaybackConfiguration>?) = heard(configs.orEmpty())
    }
    runCatching {
      manager.registerAudioPlaybackCallback(callback, main)
      audio = manager
      hears = callback
      main.post { runCatching { heard(manager.activePlaybackConfigurations) } }
    }
  }

  fun leave() {
    hears?.let { runCatching { audio?.unregisterAudioPlaybackCallback(it) } }
    hears = null
    main.removeCallbacks(ended)
    main.removeCallbacks(nobody)
    on = false
    alone = false
  }

  private fun heard(configs: List<AudioPlaybackConfiguration>) {
    val sounds = configs.any { it.audioAttributes.usage == AudioAttributes.USAGE_ALARM }
    if (!sounds) {
      if (on) main.postDelayed(ended, PAUSE_MS)
      return
    }
    main.removeCallbacks(ended)
    if (on) return
    on = true
    began = System.currentTimeMillis()
    main.postDelayed(nobody, ALONE_MS)
    bringBack()
    changed()
  }

  private val ended = Runnable {
    on = false
    alone = false
    main.removeCallbacks(nobody)
    changed()
  }

  private val nobody = Runnable {
    alone = true
    changed()
  }

  private fun changed() {
    Running.current?.read()
    NotificationCenterService.again()
  }

  /** What belongs to an alarm by the look of it, whether it rings or not. */
  private fun isAlarm(sbn: StatusBarNotification): Boolean {
    val n = sbn.notification
    if (n.category == Notification.CATEGORY_CALL || n.category == Notification.CATEGORY_TRANSPORT) return false
    return n.category == Notification.CATEGORY_ALARM || n.flags and Notification.FLAG_INSISTENT != 0 ||
      (!sbn.isClearable && (n.fullScreenIntent != null || CLOCK.containsMatchIn(sbn.packageName)))
  }

  /**
   * A reminder that sounds as an alarm: the channel of its notification says so, or the kind of it does. Without this the pill only
   * said "An alarm is ringing" with the clock's icon, though a to-do app was heard (the owner's film of 1 January, 12:29 pm).
   */
  private fun reminds(sbn: StatusBarNotification): Boolean {
    if (!on || abs(sbn.postTime - began) >= TOGETHER_MS || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val n = sbn.notification
    val service = NotificationCenterService.instance ?: return false
    if (sbn.packageName == service.packageName || n.category in TALK) return false
    val rank = NotificationListenerService.Ranking()
    val known = runCatching { service.currentRanking.getRanking(sbn.key, rank) }.getOrDefault(false)
    // One that makes no sound by itself: its app may play one on its own, which only tells once nothing else has come.
    if (known && rank.importance >= NotificationManager.IMPORTANCE_DEFAULT && rank.channel?.audioAttributes?.usage == AudioAttributes.USAGE_ALARM && rank.channel?.sound != null) return true
    return alone && (n.category in REMINDS || REMINDER.containsMatchIn(sbn.packageName))
  }

  private fun ends(n: Notification) = n.actions.orEmpty().any { it.title != null && ENDS.containsMatchIn(it.title) }

  /** The notification of what rings now. */
  fun isIt(sbn: StatusBarNotification): Boolean {
    val n = sbn.notification
    if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0 || !isAlarm(sbn) && !(on && abs(sbn.postTime - began) < TOGETHER_MS)) return false
    if (n.category == Notification.CATEGORY_CALL || n.category == Notification.CATEGORY_TRANSPORT) return false
    val screen = n.fullScreenIntent != null
    val alarm = n.category == Notification.CATEGORY_ALARM
    // It may only shake the phone: then it says so itself, with a screen of its own and a button that ends it.
    if (alarm && screen && !sbn.isClearable && ends(n)) return true
    if (!on) return false
    if (reminds(sbn)) return true
    // One that still counts down is another one.
    if (n.extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN) && n.`when` > System.currentTimeMillis() + 1000) return false
    if (n.flags and Notification.FLAG_INSISTENT != 0 || (screen && isAlarm(sbn))) return true
    if (ends(n) && (alarm || (!sbn.isClearable && CLOCK.containsMatchIn(sbn.packageName)))) return true
    return abs(sbn.postTime - began) < TOGETHER_MS && (screen || alarm || (!sbn.isClearable && ends(n)))
  }

  /**
   * As long as one is hidden for a while, Android passes over everything its app posts under the same number: the next alarm rang
   * unseen. The launcher hid some for a day when they were swiped away. They come back with what they say now; one whose app
   * has taken it away in the meantime does not. So it was with the recorder after one "Clear" (the owner's film of 31 Dec, 4:54 pm).
   */
  fun bringBack() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val service = NotificationCenterService.instance ?: return
    runCatching {
      val hidden = service.snoozedNotifications.orEmpty().filter { !it.isClearable && (isAlarm(it) || Running.lasts(it)) }
      hidden.forEach { service.snoozeNotification(it.key, 100L) }
      if (hidden.isNotEmpty()) Log.w(TAG, "Alarm or recording: ${hidden.size} hidden brought back")
    }.onFailure { Log.w(TAG, "Alarm: none brought back (${it.javaClass.simpleName})") }
  }

  // ---- One without a notification ----

  private fun shows() = Intent(AlarmClock.ACTION_SHOW_ALARMS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  private fun stops() = Intent(AlarmClock.ACTION_DISMISS_ALARM).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  /** The phone's clock. */
  fun clock(context: Context): String =
    runCatching { shows().resolveActivity(context.packageManager)?.packageName }.getOrNull()?.takeIf { it != "android" }.orEmpty()

  fun mayStop(context: Context) = Build.VERSION.SDK_INT >= 23 && runCatching { stops().resolveActivity(context.packageManager) != null }.getOrDefault(false)

  fun open(context: Context) {
    runCatching { context.startActivity(shows()) }.onFailure { Log.w(TAG, "Alarm: no clock to open (${it.javaClass.simpleName})") }
  }

  /** Android's own way to ask the clock. Rings it on after that, the clock is opened, to be stopped there. */
  fun stop(context: Context) {
    runCatching { context.startActivity(stops()) }
    main.postDelayed({ if (on) open(context) }, STILL_MS)
  }
}
