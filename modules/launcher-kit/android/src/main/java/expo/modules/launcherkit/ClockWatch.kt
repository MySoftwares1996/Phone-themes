package expo.modules.launcherkit

import android.content.Context
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.text.format.DateFormat
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Calendar
import java.util.Date
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * The stopwatch or timer of a clock app that tells nobody of it. ColorOS' Clock posts no notification while it is on the screen
 * (the owner's screenshot of 31 Dec, 11:12 pm: a stopwatch ran, and neither the pill nor the Notification Center knew), and
 * others keep theirs back in the same way. So the time that runs is read off the app's own page, as a screen reader would, only
 * while that app is in front. Nothing of it is kept but when it began or will be over.
 *
 * As soon as the clock has a notification of its own for it, that one counts, and this steps back.
 */
internal object ClockWatch {
  private const val TAG = "PhoneThemes"
  const val KEY = "launcherkit.clock"
  private val CLOCKS = Regex("clock|timer|stopwatch", RegexOption.IGNORE_CASE)
  /** "4:59", "01:04:59", "00:37.96"; not "6:30 AM". */
  private val TIME = Regex("(?<![\\d:.,])(?:(\\d{1,2}):)?(\\d{1,3}):([0-5]\\d)(?:[.,](\\d{1,3}))?(?![\\d:])(?!\\s?[ap]\\.?m\\b)", RegexOption.IGNORE_CASE)
  /** As a screen reader says it: "4 minutes 59 seconds". */
  private val SAID = Regex("(?:(\\d{1,2})\\s*h[a-z]*[\\s,]*)?(?:(\\d{1,3})\\s*min[a-z]*[\\s,]*)?(\\d{1,2})(?:[.,](\\d{1,3}))?\\s*s(?:ec[a-z]*)?\\b", RegexOption.IGNORE_CASE)
  private const val EVERY_MS = 2500L
  private const val OVER_MS = 3000L
  /** So long a stopwatch that stands still is shown on. */
  private const val HELD_MS = 180_000L
  private const val TAPPED_MS = 3500L

  /** What runs. [at]: when it began, or when it is over ([down]), by the time since the phone was started. [held]: it stands at this. */
  class Run(val app: String, val down: Boolean, val at: Long, val held: Long = -1L, val heldAt: Long = 0L, val since: Long = SystemClock.elapsedRealtime()) {
    fun now(t: Long) = if (held >= 0) held else if (down) at - t else t - at
  }

  /** One look at the page: every time on it in thousandths, and which of its parts is chosen. */
  class Seen(val at: Long, val times: List<Long>, val chosen: Set<String>)

  /** Two looks compared: what went on between them. */
  class Tick(val down: Boolean, val at: Long, val value: Long, val seen: Long)

  private val main = Handler(Looper.getMainLooper())
  private val eyes by lazy { Executors.newSingleThreadExecutor { Thread(it, "clock-watch").apply { priority = Thread.MIN_PRIORITY + 1 } } }

  @Volatile private var run: Run? = null
  /** The page that it was last seen to go on on, and what it stood at. */
  private var home: Set<String> = emptySet()
  private var before: Seen? = null
  private var maybe: Tick? = null
  /** Since when nothing goes on where it went on before. */
  private var still = 0L
  private var app: String? = null
  private var tappedAt = 0L
  private var cameAt = 0L
  private var told = false

  fun isClock(name: String?) = name != null && CLOCKS.containsMatchIn(name)

  private fun on(own: Context) = RecentList.tune(own).optBoolean("clockWatch", true)

  /** Something was tapped in this app just now: a timer that begins was begun by that. */
  fun tapped(name: String) = Copies.packageOf(name) == app && SystemClock.uptimeMillis() - tappedAt < TAPPED_MS

  /** This app came to the front, or the home screen (null). Main thread. */
  fun came(name: String?) {
    main.removeCallbacks(looks)
    app = name?.takeIf(::isClock)
    before = null
    maybe = null
    still = 0L
    told = false
    cameAt = SystemClock.uptimeMillis()
    if (app != null) main.postDelayed(looks, 350)
  }

  /** A tap in some app. Soon after it, it is looked at often: a timer is to be in the pill at once. */
  fun clicked(name: String?) {
    if (name == null || name != app) return
    tappedAt = SystemClock.uptimeMillis()
    main.removeCallbacks(looks)
    main.postDelayed(looks, 140)
  }

  private val looks: Runnable = object : Runnable {
    override fun run() {
      val own = LockScreenService.instance ?: return
      val name = app ?: return
      if (!on(own)) return
      // Something of the launcher's own lies over it, or the screen is off: not now.
      if (OwnScreens.strip?.inFront != name || OwnScreens.front != null || own.getSystemService(PowerManager::class.java)?.isInteractive != true) {
        main.postDelayed(this, EVERY_MS)
        return
      }
      eyes.execute {
        val seen = runCatching { read(own, name) }.onFailure { Log.w(TAG, "Clock: not read (${it.javaClass.simpleName})") }.getOrNull()
        main.post {
          if (app != name) return@post
          if (seen != null) takes(own, name, seen)
          main.removeCallbacks(this)
          main.postDelayed(this, if (SystemClock.uptimeMillis() - maxOf(tappedAt, cameAt) < 3000) 240 else EVERY_MS)
        }
      }
    }
  }

  // ---- Reading ----

  private fun read(own: LockScreenService, name: String): Seen? {
    val root = own.rootInActiveWindow ?: return null
    if (root.packageName?.toString() != name) return null
    val at = SystemClock.elapsedRealtime()
    val times = LinkedHashSet<Long>()
    val chosen = HashSet<String>()
    var left = 500
    fun words(n: AccessibilityNodeInfo) = listOfNotNull(n.text?.toString(), n.contentDescription?.toString()).filter { it.isNotBlank() }
    fun walk(n: AccessibilityNodeInfo, deep: Int) {
      if (left-- <= 0 || deep > 40) return
      words(n).forEach { times += timesIn(it) }
      val parts = StringBuilder()
      for (i in 0 until n.childCount) {
        val child = n.getChild(i) ?: continue
        // "00:" and "37" and ".96" may each stand by itself.
        if (child.childCount == 0) child.text?.let { parts.append(it.toString().trim()) }
        if (child.isSelected || child.isChecked) words(child).ifEmpty { listOfNotNull(child.viewIdResourceName) }.forEach { if (timesIn(it).isEmpty()) chosen += it }
        walk(child, deep + 1)
      }
      if (parts.isNotEmpty()) times += timesIn(parts.toString())
    }
    walk(root, 0)
    return Seen(at, times.take(24), chosen)
  }

  /** Every time written there, in thousandths of a second. */
  fun timesIn(words: String): List<Long> {
    fun part(of: String) = of.padEnd(3, '0').take(3).toLong()
    fun all(from: Regex) = from.findAll(words).map { m ->
      val (h, min, s, f) = m.destructured
      ((h.toLongOrNull() ?: 0) * 3600 + (min.toLongOrNull() ?: 0) * 60 + s.toLong()) * 1000 + if (f.isEmpty()) 0 else part(f)
    }.toList()
    return all(TIME).ifEmpty { all(SAID) }
  }

  /** Whether this is the time of day, somewhere in the world, and not a stopwatch. */
  private fun ofDay(value: Long): Boolean {
    val now = Calendar.getInstance()
    val minute = now.get(Calendar.MINUTE)
    val second = now.get(Calendar.SECOND)
    val s = value / 1000
    // "23:12:18": there are places half an hour or a quarter apart.
    return s >= 3600 && (s / 60 % 60 - minute).mod(15L) == 0L && abs(s % 60 - second) <= 2
  }

  /** What went on between two looks, as time itself did: the longest that counts up, or the one that is over first. */
  fun ticks(a: Seen, b: Seen, ofDay: (Long) -> Boolean = ::ofDay): Tick? {
    val passed = b.at - a.at
    if (passed < 180) return null
    val found = b.times.filter { it !in a.times && !ofDay(it) }.mapNotNull { v ->
      // Whole seconds are up to one off.
      val fine = v % 1000 != 0L
      a.times.firstOrNull { w -> w != v && abs(abs(v - w) - passed) <= if (fine && w % 1000 != 0L) 400 else 1080 }
        ?.let { w -> Tick(v < w, if (v < w) b.at + v else b.at - v, v, b.at) }
    }
    return found.filter { !it.down }.maxByOrNull { it.value } ?: found.filter { it.down }.minByOrNull { it.value }
  }

  private fun takes(own: Context, name: String, now: Seen) {
    val last = before
    before = now
    if (!told && now.times.isEmpty().not()) {
      told = true
      Log.i(TAG, "Clock: $name, ${now.times.size} times on its page, chosen ${now.chosen.size}")
    }
    if (last == null) return
    val tick = ticks(last, now)
    if (tick != null) {
      if (!sure(maybe, tick, now.at - last.at)) return
      still = 0L
      home = now.chosen
      val known = run?.takeIf { it.app == name && it.down == tick.down && it.held < 0 && abs(it.at - tick.at) < 1300 }
      if (known == null) set(Run(name, tick.down, tick.at))
      return
    }
    val r = run?.takeIf { it.app == name } ?: return
    // Whole seconds look the same for a moment.
    if (r.held < 0) {
      if (now.chosen != home || home.isEmpty() && now.times.isEmpty()) { still = 0L; return }
      if (still == 0L) still = last.at
      if (now.at - still < 1500) return
      // The page is there on which it ran, and nothing runs on it.
      val stands = now.times.filter { it in last.times && it > 0 && if (r.down) it >= r.now(now.at) + 900 && it <= r.now(still) + 2500 else it <= r.now(now.at) - 900 && it >= r.now(still) - 2500 }
      val value = if (r.down) stands.minOrNull() else stands.maxOrNull()
      still = 0L
      // Not known which of the pages it is: then it may well go on.
      if (value != null) set(Run(name, r.down, r.at, value, now.at, r.since)) else if (home.isNotEmpty()) set(null)
    } else if (now.chosen == home && now.times.none { abs(it - r.held) < 1000 } && last.times.none { abs(it - r.held) < 1000 }) set(null)
  }

  /** Hundredths are sure by themselves. Whole seconds may be a wheel that is being turned: those are, once they keep the time. */
  private fun sure(was: Tick?, now: Tick, between: Long): Boolean {
    if (now.value % 1000 != 0L) return true
    val fits = was != null && was.down == now.down && abs(was.at - now.at) < if (between < 600) 500 else 1100
    if (fits && now.seen - was!!.seen >= 700) return true
    if (!fits) maybe = now
    return false
  }

  // ---- What it is shown as ----

  private fun set(now: Run?) {
    if (run == null && now == null) return
    run = now
    changed()
  }

  private fun changed() {
    Running.current?.anew()
    NotificationCenterService.again()
  }

  /** What runs, if it still does. Any thread. */
  fun current(): Run? {
    val r = run ?: return null
    val now = SystemClock.elapsedRealtime()
    if (r.held >= 0) return r.takeIf { now - r.heldAt < HELD_MS }
    if (r.down && r.at + OVER_MS < now) return null
    return r
  }

  /** When it looks different by itself: over, or shown long enough. */
  fun ends(r: Run): Long? = (if (r.held >= 0) r.heldAt + HELD_MS else if (r.down) r.at + OVER_MS else null)?.let { it - SystemClock.elapsedRealtime() }

  /** The clock tells of it itself, as most do while they are not in front: that counts, and is known here as its page comes back. */
  fun adopts(a: Act) {
    val name = Copies.packageOf(a.app)
    if (!isClock(name) || a.written > 0 && a.held >= 0) return
    main.post {
      val r = run
      val now = SystemClock.elapsedRealtime()
      if (a.held >= 0) { if (r?.app != name || r.held < 0 || abs(r.held - a.held) > 1300) run = Run(name, a.down, 0L, a.held, now) }
      else if (a.clock != 0L && (r?.app != name || r.held >= 0 || r.down != a.down || abs(r.at - a.clock) > 1300)) run = Run(name, a.down, a.clock)
    }
  }

  /** It has taken that back. While its page is in front it goes on there; else it is over. */
  fun dropped(name: String) {
    val app = Copies.packageOf(name)
    main.postDelayed({ if (run?.app == app && OwnScreens.strip?.inFront != app && Running.current?.tells(app) != true) set(null) }, 900)
  }

  fun hide() = set(null)

  /** For the pill. [icon]: the clock app's own. */
  fun act(r: Run, icon: Pic?, colour: Int, opens: () -> Unit): Act =
    Act(r.app + if (r.down) "/timer" else "/clock").apply {
      app = r.app
      kind = "timers"
      title = if (r.down) "Timer" else "Stopwatch"
      text = if (r.held >= 0) "Paused" else ""
      down = r.down
      if (r.held >= 0) held = r.held else clock = r.at
      this.icon = icon
      this.colour = if (colour == Color.WHITE) Color.rgb(255, 159, 10) else colour
      keys = listOf(Act.Key("Hide") { hide() })
      open = opens
      since = r.since
    }

  /** For the Notification Center: the same card as every other one. */
  fun card(context: Context, label: (String) -> String): Map<String, Any?>? {
    val r = current() ?: return null
    val now = SystemClock.elapsedRealtime()
    val at = Date(System.currentTimeMillis() + r.at - now)
    val clock = DateFormat.getTimeFormat(context).format(at)
    return mapOf(
      "key" to KEY,
      "packageName" to r.app,
      "appName" to label(r.app),
      "title" to if (r.down) "Timer" else "Stopwatch",
      "text" to if (r.held >= 0) "Paused at ${Act.clockOf(r.held / 1000)}" else if (r.down) "Rings at $clock" else "Running since $clock",
      "postTime" to (System.currentTimeMillis() + r.since - now).toDouble(),
      "secret" to false,
      "clearable" to false,
      "rings" to false,
      "actions" to listOf(mapOf("index" to 0, "title" to "Hide", "reply" to false)),
    )
  }

  fun open(context: Context) {
    val name = run?.app ?: return
    OwnScreens.strip?.opens(name)
    runCatching { RecentList.start(context, name, Launching.soft(true)?.toBundle()) }.onFailure { Log.w(TAG, "Clock: not opened (${it.javaClass.simpleName})") }
  }
}
