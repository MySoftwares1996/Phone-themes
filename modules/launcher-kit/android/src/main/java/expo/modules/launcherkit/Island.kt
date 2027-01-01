package expo.modules.launcherkit

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextPaint
import android.text.TextUtils
import android.view.MotionEvent
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/** One thing that is running, as the pill round the camera shows it. All of it comes from the app's own notification. */
internal class Act(var id: String) {
  /** One of the card's buttons. */
  class Key(val words: String, val red: Boolean = false, val faint: Boolean = false, val green: Boolean = false, val yellow: Boolean = false, val press: () -> Unit)

  /** The song that is on. Times in thousandths of a second. */
  class Song(val on: Boolean, val at: Long, val since: Long, val rate: Float, val long: Long, val move: ((Long) -> Unit)?) {
    fun now(): Long {
      val at = if (on) at + ((SystemClock.elapsedRealtime() - since) * rate).toLong() else at
      return if (long > 0) at.coerceIn(0, long) else max(0, at)
    }
  }

  var app = ""
  /** "music", "calls", "timers", "downloads", "directions", "live" (food, a cab, a score) or "battery": as they are chosen by in Settings. */
  var kind = "live"
  /** A call comes before everything else. */
  var call = false
  /** That call is not answered yet. */
  var rings = false
  /** An alarm or a timer that rings now: its card opens by itself. */
  var alarm = false
  var icon: Pic? = null
  var colour = Color.WHITE
  var title = ""
  var text = ""
  /** The app's own few words: "12 min", "200 m", "182/4". */
  var value = ""
  /** How far it has come, 0 to 1, or -1 when the app does not say. */
  var part = -1f
  /** It goes on, and nobody knows for how long. */
  var busy = false
  /** The way to go in this many steps, with [who] on it and [end] at its end; 0 for a plain line. */
  var steps = 0
  var who: Pic? = null
  var end: Pic? = null
  /** A clock: when it began, or when it will be over ([down]), by the time since the phone was started. */
  var clock = 0L
  var down = false
  /** The clock stands still at this many thousandths. */
  var held = -1L
  /** Its app writes the time itself, once in so many thousandths of a second and last at [told]; 0 when Android counts it. */
  var written = 0L
  var told = 0L
  var song: Song? = null
  /** The icon of the app that plays it, on the song's card. */
  var badge: Pic? = null
  var keys: List<Key> = emptyList()
  var open: (() -> Unit)? = null
  /** That brings a page of its app to the front, and is no mere word to it. */
  var leads = true
  /** Its turn: what began last has the highest. */
  var began = 0L
  /** When it began, by the time since the phone was started. */
  var since = 0L
  /** When its icon changed (another song): the one before goes softly. */
  var turned = 0L
  var before: Pic? = null

  val music get() = song != null
  val timed get() = clock != 0L || held >= 0

  /** The same thing, as its app tells of it now. */
  fun take(new: Act) {
    if (new.music && icon != null && new.icon !== icon) {
      before = icon
      turned = SystemClock.uptimeMillis()
    }
    app = new.app
    kind = new.kind
    call = new.call
    rings = new.rings
    alarm = new.alarm
    icon = new.icon ?: icon
    colour = new.colour
    title = new.title
    text = new.text
    value = new.value
    part = new.part
    busy = new.busy
    steps = new.steps
    who = new.who
    end = new.end
    clock = new.clock
    down = new.down
    held = new.held
    song = new.song
    badge = new.badge
    keys = new.keys
    open = new.open
    leads = new.leads
  }

  /** The time on its clock, in seconds. */
  fun seconds(): Long {
    if (held >= 0) return (held + 500) / 1000
    val now = SystemClock.elapsedRealtime()
    return if (down) max(0, clock - now + 500) / 1000 else max(0, now - clock) / 1000
  }

  fun words(): String = when {
    timed -> clockOf(seconds())
    value.isNotEmpty() -> value
    part >= 0 && steps == 0 -> "${(part * 100).toInt()}%"
    else -> ""
  }

  companion object {
    fun clockOf(seconds: Long): String {
      val s = max(0, seconds)
      val tail = (s % 60).toString().padStart(2, '0')
      val hours = s / 3600
      return if (hours > 0) "$hours:${(s / 60 % 60).toString().padStart(2, '0')}:$tail" else "${s / 60}:$tail"
    }
  }
}

/** Half the small pill's height, and how far its light line goes out beyond the black, in dp. */
internal const val PILL_HALF = 14.5f
internal const val PILL_EDGE = 1.25f

/**
 * The black pill round the camera with everything that is running in it, as the owner approved it: small round the
 * camera, and a card with the app's own buttons after a tap. It does not grow by itself (the owner, 30 Dec: "This large
 * pill should show only if I click small pill bar only"); only what rings opens its card. One engine draws every app.
 * All sizes are in dp; the canvas it is given is scaled to them.
 */
internal class Island(private val context: Context, private val home: Home) {
  interface Home {
    /** Something moves: another frame is wanted. */
    fun wake()
    /** It is small or open now: the windows it is drawn in and touched through follow. */
    fun posed()
    /** A touch that did something is felt. */
    fun felt()
    /** What a tap on [a] opens grows out of the pill: it is shown then, and [then] opens it. False: not this one. [same]: it opens as it was. */
    fun grows(a: Act, same: Boolean, then: () -> Unit): Boolean
  }

  /**
   * A whole page that goes into the pill, or comes out of it: the call screen. [face]: the caller on it, and [at] where, in parts of
   * the page's width. Any other app's has its own [colour]; its picture in the pill, [face], comes to the middle of the page as that melts.
   */
  class Page(val picture: Bitmap?, val face: Pic?, val at: RectF?, val colour: Int = 0, /** The same without what will be out of date later: the time of the call. */ val later: Bitmap? = null) {
    val app get() = colour != 0
  }

  enum class Pose { IDLE, SMALL, CARD, PAGE }

  var pose = Pose.IDLE
    private set
  private val main = Handler(Looper.getMainLooper())
  private val list = mutableListOf<Act>()
  /** In the pill, in the round one beside it, and on the open card. */
  private var first: Act? = null
  private var second: Act? = null
  private var card: Act? = null
  /** Those before them, which go as the others come. */
  private var old: Act? = null
  private var was: Act? = null
  /** Whose card it was that closes: its words go with it, though it may have ended and another stands in the pill. */
  private var closing: Act? = null
  private var turns = 0L

  private val w = Spring(PILL, 16f, 0.84f)
  private val h = Spring(TALL, 14.5f, 0.88f)
  private val r = Spring(14.5f, 16f)
  private val ix = Spring(7.5f, 15.5f, 0.9f)
  private val iy = Spring(4.8f, 15.5f, 0.9f)
  private val size = Spring(19.4f, 15.5f, 0.9f)
  private val corner = Spring(5.6f, 15.5f, 0.9f)
  private val big = Spring(0f, 15.5f, 0.9f)
  private val body = Spring(0f, 13f)
  private val on = Spring(0f, 14f)
  private val swap = Spring(1f, 13f)
  private val bar = Spring(1f, 16f)
  private val puff = Spring(0f, 17f, 0.55f)
  private val round = Spring(0f, 13.5f, 0.74f)
  private val roundSwap = Spring(1f, 14f)
  private val row = Spring(0f, 14f, 0.9f)
  private val small = Spring(PILL, 15f)
  /** Whether the pill is there at all. */
  private val there = Spring(1f, 24f)

  // ---- The call screen in it ----
  private var page: Page? = null
  /** From the pill's place at the camera (0) to the whole screen's (1), and how far down the page has been pulled. */
  private val spread = Spring(0f, PAGE_TALL)
  private val drop = Spring(0f, 30f)
  /** What is laid under it, until what is really there has been drawn; and how much of the page itself is gone. */
  private val ground = Spring(0f, 24f)
  private val clear = Spring(0f, 24f)
  /** The page's picture has been changed for a newer one, which comes softly over the one before. */
  private val fresh = Spring(1f, 15f)
  private var wore: Bitmap? = null
  private var behind: Bitmap? = null
  /** What happens once it fills the screen, and once it has gone. */
  private var filled: (() -> Unit)? = null
  /** It has come out of the open card, or out of the small pill: that one's own words go and come with it. */
  private var fromCard = false
  private var landed = 0L
  /** When it was last told anything: it never lies there for good. */
  private var told = 0L
  private var wasWhole = false

  private val springs = listOf(w, h, r, ix, iy, size, corner, big, body, on, swap, bar, puff, round, roundSwap, row, small, there, spread, drop, ground, clear, fresh)

  /** The whole screen is needed: a page is on its way. */
  val whole get() = pose == Pose.PAGE || page != null || ground.x > 0.004f
  /** It comes out of the pill: what is under it is not to be touched. */
  val growing get() = pose == Pose.PAGE && fromCard
  /** So much of the screen is the page's. */
  val far get() = if (whole) part((h.x - 134) / (deep - 134)) else 0f
  /** Something lies under it, so that nobody sees how the real page goes. */
  val backed get() = ground.goal == 1f

  /** For the bar beside it: how wide the pill is, how far the round one is out, and how much of the bar shows. */
  val wide get() = small.x
  val beside get() = part(round.x)
  val rest get() = part(bar.x)
  /** The same, where it is going. */
  val wideSoon get() = small.goal
  val besideSoon get() = list.size > 1
  val empty get() = list.isEmpty()
  /** How much of it is to be seen. */
  val shown get() = part(there.x)
  /** A call is on. */
  val calls get() = list.firstOrNull()?.call == true
  val opened get() = pose == Pose.CARD
  /** Reaches out of the bar, or is on its way back into it. */
  val large get() = opened || h.x > TALL + 6 || row.x > 0.02f
  private var wasLarge = false

  /** Locked, or no pill on the screen: nothing opens. */
  var shy = false
    set(value) {
      if (field == value) return
      field = value
      if (value) shut()
    }

  /** The person's own choices. */
  var look = BarLook()
    set(value) {
      if (field == value) return
      field = value
      if (!opened && pose != Pose.PAGE) go(pose)
      home.wake()
    }

  /** Without anything in it: the empty pill, or gone into the camera where it is not wanted then. */
  private val idle get() = if (look.pill == "always") look.long else TALL
  private val stays get() = look.pill == "always" || list.isNotEmpty()

  /** At its place at once, before it is seen for the first time. */
  fun settle() {
    go(pose)
    springs.forEach { it.put(it.goal) }
  }

  // Where it was drawn last, for the touches: the canvas' scale, the camera's middle, the pill's upper edge, the screen.
  private var u = 1f
  private var cx = 180f
  private var top = 5.55f
  private var screen = 359f
  private var deep = 790f
  private val full get() = min(CARD, screen - 16)

  // ---- What runs ----

  /** Calls first, then an alarm, then what began last. */
  private val order = compareByDescending<Act> { it.call }.thenByDescending { it.alarm }.thenByDescending { it.began }

  /** Everything that runs now, the oldest first. [quiet]: it ran before anyone looked, so it opens nothing. */
  fun set(now: List<Act>, quiet: Boolean) {
    list.filter { a -> now.none { it.id == a.id } }.forEach(::end)
    for (a in now) {
      val known = list.firstOrNull { it.id == a.id }
      if (known != null) known.take(a) else begin(a, quiet)
    }
    // Its app may have added or taken away a line or the buttons.
    if (opened) go(Pose.CARD)
    home.wake()
  }

  private fun begin(a: Act, quiet: Boolean) {
    a.began = ++turns
    list.add(a)
    list.sortWith(order)
    show()
    // What rings is the only one that opens by itself: its buttons are wanted now.
    if (a.alarm && !quiet && list[0] === a) open(a)
  }

  private fun end(a: Act) {
    list.remove(a)
    // The page that comes out of its card is what has ended it.
    if (card === a && pose != Pose.PAGE) {
      closing = a
      card = null
      was = null
      go(if (list.isEmpty()) Pose.IDLE else Pose.SMALL)
    }
    show()
  }

  /** Puts the first in the pill and the next in the round one beside it. */
  private fun show() {
    val a = list.getOrNull(0)
    val b = list.getOrNull(1)
    if (a != null && a !== first) {
      if (first != null && on.x > 0.05f) turn(first)
      first = a
    }
    on.go(if (a == null) 0f else 1f, if (a == null) 26f else 14f)
    if (b != null && b !== second) {
      if (second != null && round.x > 0.05f) {
        roundSwap.put(0f)
        roundSwap.go(1f)
      }
      second = b
    }
    round.go(if (b == null) 0f else 1f, if (b == null) 19f else 13.5f)
    if (!opened && pose != Pose.PAGE) go(if (a == null) Pose.IDLE else Pose.SMALL)
  }

  /** The one before goes as the other comes. */
  private fun turn(from: Act?) {
    old = from
    swap.put(0f)
    swap.go(1f)
  }

  private fun go(next: Pose) {
    // A whole page takes a little longer than a card.
    val slow = page != null || next == Pose.PAGE
    pose = next
    val a = if (next == Pose.CARD) card else first
    val m = a?.music == true
    fun to(w: Float, h: Float, r: Float, x: Float, y: Float, s: Float, c: Float, b: Float) {
      this.w.go(w, if (slow) PAGE_WIDE else 16f)
      this.h.go(h, if (slow) PAGE_TALL else 14.5f)
      this.r.go(r, if (slow) 12f else 16f)
      val near = if (slow) 11.5f else 15.5f
      ix.go(x, near)
      iy.go(y, near)
      size.go(s, near)
      corner.go(c, near)
      big.go(b, near)
    }
    spread.go(if (next == Pose.PAGE) 1f else 0f, PAGE_TALL)
    drop.go(0f, PAGE_TALL)
    when (next) {
      Pose.PAGE -> {
        val at = page?.at
        val x = if (at != null) at.left * screen else ix.goal
        val y = if (at != null) at.top * screen else iy.goal
        val s = if (at != null) at.width() * screen else size.goal
        to(screen, deep, 40f, x, y, s, s / 2, if (fromCard && card != null) 1f else 0f)
      }
      Pose.CARD -> to(full, tall(a), 40f, if (m) 18f else 16f, if (m) 20f else 22f, if (m) 62f else 42f, if (m) 14f else 11.4f, 1f)
      else -> to(if (next == Pose.SMALL) smallWidth(first) else idle, TALL, 14.5f, 7.5f, 4.8f, 19.4f, 5.6f, 0f)
    }
    // It comes at once, and goes when it has drawn itself together round the camera.
    small.go(if (list.isEmpty()) idle else smallWidth(first))
    val seen = stays || slow
    there.go(if (seen) 1f else 0f, if (seen) 34f else 11f)
    body.go(if (opened) 1f else 0f, if (opened) 12f else 34f)
    bar.go(if (opened) 0f else 1f, if (opened) 26f else 13f)
    val others = opened && list.size > 1
    row.go(if (others) 1f else 0f, if (others) 11f else 30f)
    home.posed()
    home.wake()
  }

  fun open(a: Act? = first) {
    if (a == null || shy || pose == Pose.PAGE || a !in list) return
    if (opened && card != null && a !== card) {
      was = card
      swap.put(0f)
      swap.go(1f)
      body.put(0.3f)
    } else {
      was = null
      if (a !== first) turn(first) else swap.put(1f)
    }
    card = a
    closing = null
    go(Pose.CARD)
  }

  fun close() {
    if (!opened) return
    val a = card
    closing = a
    card = null
    was = null
    if (a !== first) turn(a)
    go(if (list.isEmpty()) Pose.IDLE else Pose.SMALL)
  }

  /** At once, unseen. */
  private fun shut() {
    main.removeCallbacks(hold)
    finger = null
    press = -1
    drag = -1f
    card = null
    was = null
    val waits = filled
    filled = null
    page = null
    wore = null
    go(if (list.isEmpty()) Pose.IDLE else Pose.SMALL)
    ground.go(0f)
    clear.go(0f)
    springs.forEach { it.put(it.goal) }
    behind = null
    // What was to be opened is opened all the same.
    waits?.let { main.post(it) }
  }

  // ---- The call screen goes into it, and comes out of it ----

  /**
   * [now] lies over the screen just as the page itself does, [part] as large. [under]: what is to be seen behind it as it goes,
   * until that is really there; [dark]: something is laid there in any case. [place]: it does not fill the screen any more, but
   * lies there (dp), over what lies under it already: [under] comes softly in place of that. [id]: what in the pill it goes to.
   */
  fun holds(now: Page, under: Bitmap?, dark: Boolean, part: Float, place: RectF? = null, id: String? = null) {
    if (id != null) leads(id)
    main.removeCallbacks(hold)
    finger = null
    card = null
    was = null
    page = now
    wore = null
    fresh.put(1f)
    told = SystemClock.uptimeMillis()
    filled = null
    behind = under
    fromCard = false
    landed = 0L
    go(Pose.PAGE)
    springs.forEach { if (it !== on && it !== round && it !== swap && it !== roundSwap) it.put(it.goal) }
    if (part < 1f) {
      shrunk(part)
      listOf(w, h, ix, iy, size, corner, drop).forEach { it.put(it.goal) }
    }
    if (place != null) {
      w.put(place.width())
      h.put(place.height())
      drop.put(place.top)
      r.put(CARD_ROUND)
      now.at?.let { at ->
        ix.put(at.left * place.width())
        iy.put(at.top * place.width())
        size.put(at.width() * place.width())
        corner.put(at.width() * place.width() / 2)
      }
    }
    ground.put(if (dark && place == null) 1f else 0f)
    if (dark) ground.go(1f, 20f)
    // One that Android has taken away already comes softly over that.
    clear.put(if (part < 1f) 1f else 0f)
    clear.go(0f, 40f)
    home.posed()
    home.wake()
  }

  /** This one is to stand in the pill, before all others but a call and what rings. */
  private fun leads(id: String) {
    val a = list.firstOrNull { it.id == id } ?: return
    if (list[0] === a) return
    a.began = ++turns
    list.sortWith(order)
    show()
    // Under the page nobody sees the one before go.
    old = null
    swap.put(1f)
  }

  /** What the page looks like by now, while it lies over the real one. */
  fun wears(now: Page) {
    if (pose != Pose.PAGE || clear.goal == 1f) return
    wore = page?.picture
    page = now
    fresh.put(0f)
    fresh.go(1f)
    go(Pose.PAGE)
  }

  /** It goes with the finger, which is [up] dp up. */
  fun pulls(up: Float) {
    if (pose != Pose.PAGE || fromCard) return
    told = SystemClock.uptimeMillis()
    shrunk(1 - 0.62f * part(up / 520))
    home.wake()
  }

  private fun shrunk(k: Float) {
    val at = page?.at
    w.go(screen * k, 30f)
    h.go(deep * k, 30f)
    drop.go(14 * (1 - k) / 0.62f, 30f)
    if (at == null) return
    ix.go(at.left * screen * k, 30f)
    iy.go(at.top * screen * k, 30f)
    size.go(at.width() * screen * k, 30f)
    corner.go(at.width() * screen * k / 2, 30f)
  }

  /** The finger has let go of it: it fills the screen again, and the page itself is there. */
  fun stays() {
    if (pose != Pose.PAGE) return
    filled = ::ends
    go(Pose.PAGE)
  }

  /** It draws itself together round the camera. */
  fun lands() {
    if (pose != Pose.PAGE) return
    filled = null
    landed = SystemClock.uptimeMillis()
    go(if (list.isEmpty()) Pose.IDLE else Pose.SMALL)
  }

  /** What is really behind it is there. */
  fun bares() {
    ground.go(0f, 24f)
    home.wake()
  }

  /** [now] comes out of [a], on its open card or in the small pill. [then]: once nothing else is to be seen. */
  fun grows(a: Act, now: Page, then: () -> Unit) {
    main.removeCallbacks(hold)
    finger = null
    press = -1
    puff.go(0f)
    fromCard = true
    card = a
    was = null
    page = now
    wore = null
    fresh.put(1f)
    told = SystemClock.uptimeMillis()
    behind = null
    clear.put(0f)
    ground.put(0f)
    var done = false
    val once = {
      if (!done) {
        done = true
        then()
      }
    }
    filled = once
    go(Pose.PAGE)
    // However slow the phone is with its pictures.
    main.postDelayed(once, 480)
  }

  /** The page itself is there now, under it. */
  fun clears() {
    if (pose != Pose.PAGE) return
    clear.go(1f, 26f)
    home.wake()
  }

  /** It has gone from over the page, and the pill is there as if nothing had been. */
  private fun ends() {
    if (pose != Pose.PAGE) return
    filled = null
    page = null
    wore = null
    card = null
    fromCard = false
    go(if (list.isEmpty()) Pose.IDLE else Pose.SMALL)
    ground.go(0f)
    clear.go(0f)
    springs.forEach { it.put(it.goal) }
    behind = null
  }

  /** After each step: whether it has come to where it was to go. */
  private fun arrives(now: Long) {
    if (!whole) return
    if (pose == Pose.PAGE) {
      if (clear.goal == 1f && clear.x > 0.99f || now - told > FORGOTTEN_MS) return ends()
      if (filled != null && w.x > screen * 0.985f && h.x > deep * 0.975f) {
        val then = filled
        filled = null
        main.post { then?.invoke() }
      }
    } else if (page != null && h.x < TALL + 1.5f && ((first?.call == true || page?.app == true && first != null) && on.x > 0.95f || now - landed > 900)) {
      // The caller's picture, or the app's, stands in the pill by itself now.
      page = null
      wore = null
    }
    if (pose != Pose.PAGE && ground.goal == 1f && now - landed > 2500) ground.go(0f)
    if (ground.goal == 0f && ground.x <= 0.004f && behind != null) behind = null
  }

  // ---- Sizes ----

  /** A load: a ring in the pill, a plain line on the card. */
  private fun loads(a: Act) = a.steps == 0 && (a.part >= 0 || a.busy)
  /** The ring stands in the pill: also for a way whose app says nothing in few words. */
  private fun ringed(a: Act) = (a.part >= 0 || a.busy) && (a.steps == 0 || a.words().isEmpty())

  private fun tall(a: Act?): Float = when {
    a == null -> TALL
    a.music -> 186f
    a.steps > 0 -> if (a.keys.isEmpty()) 114f else 162f
    loads(a) -> if (a.keys.isEmpty()) 108f else 154f
    a.keys.isEmpty() -> 86f
    else -> 134f
  }

  /**
   * Words longer than the room beside the camera make the small pill a little wider, on both sides alike; hardly with the
   * round one beside it, where the signal and the battery need the room. What is still too long is written smaller.
   */
  private fun smallWidth(a: Act?): Float {
    val rest = look.long
    if (a == null || a.music || ringed(a)) return rest
    // A shorter one has less room for them, a longer one more.
    val less = (PILL - rest) / 2
    return rest + 2 * (measure(a) - ROOM + less).coerceIn(0f, (if (list.size > 1) 4f else 34f) + max(0f, less))
  }

  /** How wide its few words are, in whatever figures: the pill keeps still while a clock runs. */
  private fun measure(a: Act, size: Float = 12.5f, weight: Int = 600) =
    pen(weight, size).measureText(a.words().map { if (it.isDigit()) '0' else it }.joinToString(""))

  // ---- Time ----

  private var last = 0L
  /** Something was on its way in the last picture: then all the time that went counts, however few pictures there are. */
  private var went = false
  private val sound = FloatArray(5) { 0.17f }

  /** One frame on; true while something moves. */
  fun step(now: Long, calm: Boolean): Boolean {
    // After a rest the first picture is one small step on, not a jump.
    val dt = if (now - last > 100 && !went) 0.008f else ((now - last) / 1000f).coerceIn(0f, MOST_STEP)
    last = now
    if (pose == Pose.SMALL) smallWidth(first).let { if (it != w.goal) w.go(it) }
    small.go(if (list.isEmpty()) idle else smallWidth(first))
    var moving = false
    for (s in springs) if (s.step(dt, calm)) moving = true
    arrives(SystemClock.uptimeMillis())
    if (whole) moving = true
    if (whole != wasWhole) {
      wasWhole = whole
      main.post(home::posed)
    }
    if (large != wasLarge) {
      wasLarge = large
      main.post(home::posed)
    }
    val playing = !calm && list.any { it.song?.on == true }
    val t = now / 1000.0
    for (i in sound.indices) {
      val goal = if (playing) 0.28f + 0.72f * abs(sin(t * (3.1 + i * 0.83) + i * 1.7) * cos(t * (1.7 + i * 0.41) + i)).toFloat() else 0.17f
      sound[i] += (goal - sound[i]) * min(1f, dt * 13)
      if (!playing && sound[i] > 0.18f) moving = true
    }
    if (first?.let { now - it.turned < TURN_MS } == true || card?.let { now - it.turned < TURN_MS } == true) moving = true
    went = moving
    return moving || drag >= 0
  }

  /** After how many thousandths of a second it looks different by itself, or -1 while nothing in it goes on. */
  fun beat(calm: Boolean): Long {
    val a = (if (opened) card else first)?.takeIf { it in list } ?: return -1
    if (!calm && (a.song?.on == true || a.busy)) return 33
    if (a.song?.on == true) return 1000
    if (!a.timed || a.held >= 0) return -1
    val now = SystemClock.elapsedRealtime()
    return if (a.down) (if (a.clock + 500 <= now) -1 else (a.clock - now + 500) % 1000 + 1) else 1000 - max(0, now - a.clock) % 1000
  }

  // ---- Drawing ----

  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val photo = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val pens = HashMap<Int, TextPaint>()
  private val box = RectF()
  private val shape = Path()
  private val clip = Path()

  private fun pen(weight: Int, size: Float) = pens.getOrPut(weight) {
    TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply { typeface = StatusFont.of(context, weight) }
  }.also { it.textSize = size }

  /** The line words of [size] stand on to be in the middle of [mid]. */
  private fun foot(mid: Float, size: Float) = mid + (0.927734f - 0.244141f) * size / 2

  /** Softly, and only once the way there is nearly half done. */
  private fun late(v: Float) = part((v - 0.42f) / 0.58f).let { it * it * (3 - 2 * it) }

  private fun ink(colour: Int, strength: Float) =
    Color.argb((Color.alpha(colour) * part(strength)).toInt(), Color.red(colour), Color.green(colour), Color.blue(colour))

  private fun words(
    c: Canvas, text: String, x: Float, y: Float, size: Float, weight: Int, strength: Float,
    colour: Int = Color.WHITE, side: Paint.Align = Paint.Align.LEFT, room: Float = 0f,
  ) {
    if (strength <= 0.004f || text.isEmpty()) return
    val pen = pen(weight, size)
    pen.textAlign = side
    pen.color = ink(colour, strength)
    val shown = if (room > 0) TextUtils.ellipsize(text, pen, room, TextUtils.TruncateAt.END).toString() else text
    c.drawText(shown, x, y, pen)
  }

  private fun rounded(c: Canvas, x: Float, y: Float, wide: Float, tall: Float, corner: Float, colour: Int) {
    fill.color = colour
    c.drawRoundRect(x, y, x + wide, y + tall, corner, corner, fill)
  }

  private fun ring(c: Canvas, x: Float, y: Float, r: Float, thick: Float, a: Act, strength: Float) {
    line.strokeWidth = thick
    line.color = ink(RING, strength)
    c.drawCircle(x, y, r, line)
    line.color = ink(a.colour, strength)
    box.set(x - r, y - r, x + r, y + r)
    if (a.busy && a.part < 0) c.drawArc(box, last % 1300 / 1300f * 360 - 90, 95f, false, line)
    else c.drawArc(box, -90f, 360 * part(a.part), false, line)
  }

  private fun icon(c: Canvas, a: Act, x: Float, y: Float, s: Float, corner: Float, strength: Float) {
    val turned = part((last - a.turned) / TURN_MS.toFloat())
    if (turned < 1f) a.before?.draw(c, photo, x, y, s, corner, u, strength) else a.before = null
    a.icon?.draw(c, photo, x, y, s, corner, u, strength * turned)
  }

  /** At the right: the sound's bars, a ring for a load, else the app's own few words. */
  private fun sign(c: Canvas, a: Act, w: Float, strength: Float, b: Float = big.x) {
    if (strength <= 0.01f) return
    // From the pill to its place half way (0 to a half), and on to the card (to 1).
    fun at(pill: Float, half: Float, card: Float) = if (b < 0.5f) between(pill, half, b * 2) else between(half, card, b * 2 - 1)
    if (a.music) {
      val k = at(0.7f, 0.86f, 1f)
      c.save()
      c.translate(w - at(25f, 38f, 45f), at(7.4f, 36f, 44f))
      c.scale(k, k)
      for (i in sound.indices) {
        val tall = 20 * max(0.17f, sound[i])
        rounded(c, i * 5.65f, 10 - tall / 2, 3.4f, tall, 1.7f, ink(a.colour, strength))
      }
      c.restore()
      return
    }
    val load = ringed(a)
    if (load && b < 0.99f) {
      val k = part(b * 2)
      ring(c, between(w - 16.8f, w - 31, k), between(14.5f, 36.5f, k), between(7.2f, 12f, k), between(2.7f, 3.8f, k), a, strength * (1 - part(b * 2 - 1)))
    }
    if (load && b <= 0.5f) return
    val says = a.words()
    val fits = if (b < 0.5f) between(part((ROOM + (w - PILL) / 2) / max(1f, measure(a))), 1f, b * 2) else 1f
    val size = at(12.5f, 17f, large(a)) * fits
    val x = w - at(9f, 18f, 20f)
    val y = at(14.5f, 36.5f, 43f)
    // The card of a low battery says it in its own words.
    val much = if (load) strength * part(b * 2 - 1) else if (a.kind == "battery") strength * (1 - part(b * 2 - 1)) else strength
    if (says.isNotEmpty()) return words(c, says, x, foot(y, size), size, if (b > 0.5f) 500 else 600, much, a.colour, Paint.Align.RIGHT)
    if (load) return
    // It runs, and its app says nothing in few words: a small light.
    fill.color = ink(a.colour, strength * (1 - part(b * 2 - 1)))
    c.drawCircle(w - at(16.8f, 31f, 31f), y, at(2.9f, 4.6f, 4.6f), fill)
  }

  /** The size of its words on the card: a clock one looks at is the largest. */
  private fun large(a: Act) = if (a.timed && !a.call) 30f else 24f

  /** The way to go, in steps, with the one who is on it; or a plain line. */
  private fun way(c: Canvas, a: Act, y: Float, strength: Float) {
    val l = 18f
    val r = full - 18
    val e = if (a.steps > 0) r - 30 else r
    val n = max(1, a.steps)
    val gap = if (n > 1) 4f else 0f
    val one = (e - l - gap * (n - 1)) / n
    val far = part(a.part)
    for (i in 0 until n) {
      val x = l + i * (one + gap)
      rounded(c, x, y - 2.5f, one, 5f, 2.5f, ink(FAINT, strength))
      val part = part(far * n - i)
      if (part <= 0.01f && !(a.busy && a.part < 0)) continue
      c.save()
      if (a.busy && a.part < 0) {
        // Nobody knows how far: a piece goes along it.
        val at = x + one * (last % 1500 / 1500f * 1.4f - 0.4f)
        c.clipRect(max(x, at), y - 3, min(x + one, at + one * 0.4f), y + 3)
      } else c.clipRect(x, y - 3, x + one * part, y + 3)
      rounded(c, x, y - 2.5f, one, 5f, 2.5f, ink(a.colour, strength))
      c.restore()
    }
    if (a.steps == 0) return
    val x = l + (e - l) * far
    fill.color = ink(Color.BLACK, strength)
    c.drawCircle(x, y, 14.5f, fill)
    fill.color = ink(a.colour, strength)
    c.drawCircle(x, y, 12f, fill)
    val who = a.who
    if (who != null) who.draw(c, photo, x - 8.5f, y - 8.5f, 17f, 4f, u, strength)
    else {
      fill.color = ink(Color.rgb(20, 16, 8), strength)
      c.drawCircle(x, y, 3.6f, fill)
    }
    val end = a.end
    if (end != null) end.draw(c, photo, r - 19, y - 9, 18f, 4f, u, strength * 0.9f)
    else pin(c, r - 10, y, ink(Color.WHITE, strength * 0.72f))
  }

  /** The place it all goes to. */
  private fun pin(c: Canvas, x: Float, y: Float, colour: Int) {
    shape.reset()
    shape.fillType = Path.FillType.EVEN_ODD
    shape.moveTo(x, y + 6.2f)
    shape.cubicTo(x - 1.4f, y + 4.8f, x - 4.7f, y + 1.7f, x - 4.7f, y - 1.5f)
    box.set(x - 4.7f, y - 6.2f, x + 4.7f, y + 3.2f)
    shape.arcTo(box, 180f, 180f)
    shape.cubicTo(x + 4.7f, y + 1.7f, x + 1.4f, y + 4.8f, x, y + 6.2f)
    shape.close()
    shape.addCircle(x, y - 1.45f, 1.75f, Path.Direction.CW)
    fill.color = colour
    c.drawPath(shape, fill)
    shape.fillType = Path.FillType.WINDING
  }

  private class Place(val x: Float, val y: Float, val wide: Float, val tall: Float)

  private fun places(a: Act): List<Place> {
    val n = min(3, a.keys.size)
    val wide = (full - 32 - 8 * (n - 1)) / max(1, n)
    return List(n) { Place(16 + it * (wide + 8), tall(a) - 16 - 38, wide, 38f) }
  }

  private fun body(c: Canvas, a: Act, strength: Float) {
    if (strength <= 0.01f) return
    if (a.music) return player(c, a, strength)
    val room = full - 20 - (if (a.words().isEmpty()) 0f else measure(a, large(a), 500)) - 14 - 70
    val alone = a.text.isBlank()
    words(c, a.title, 70f, if (alone) foot(43f, 16f) else 39.5f, 16f, 600, strength, room = room)
    words(c, a.text, 70f, 58.5f, 14f, 400, strength * 0.62f, room = room)
    if (a.steps > 0 || loads(a)) way(c, a, 83f, strength)
    places(a).forEachIndexed { i, at ->
      val key = a.keys[i]
      val k = if (press == i) 0.95f else 1f
      c.save()
      c.translate(at.x + at.wide / 2, at.y + 19)
      c.scale(k, k)
      rounded(c, -at.wide / 2, -19f, at.wide, 38f, 19f, ink(if (key.red) RED else if (key.green) GREEN else if (key.yellow) YELLOW else if (press == i) PRESSED else KEY, strength))
      var size = 14.5f
      while (size > 12f && pen(600, size).measureText(key.words) > at.wide - 20) size -= 0.5f
      words(c, key.words, 0f, foot(0f, size), size, 600, strength, if (key.yellow) Color.BLACK else Color.WHITE, Paint.Align.CENTER, at.wide - 16)
      c.restore()
    }
  }

  /** Where the parts of the song's card are, on a card as wide as this one. */
  private fun across(x: Float) = x * full / CARD
  private val keysAt get() = floatArrayOf(36f, 107f, 171.5f, 236f, 307f).map(::across)
  private fun lineFrom(song: Act.Song) = if (max(song.long, song.now()) >= 3600_000) 66f else 56f

  private fun player(c: Canvas, a: Act, strength: Float) {
    val song = a.song ?: return
    val room = across(290f) - 94
    val alone = a.text.isBlank()
    words(c, a.title, 94f, if (alone) foot(51f, 16f) else 50.5f, 16f, 600, strength, room = room)
    words(c, a.text, 94f, 68.8f, 14f, 400, strength * 0.62f, room = room)
    val now = if (drag >= 0) (drag * song.long).toLong() else song.now()
    words(c, Act.clockOf(now / 1000), 14f, 107.9f, 11.5f, 500, strength * 0.65f)
    if (song.long > 0) words(c, "-" + Act.clockOf((song.long - now) / 1000), full - 14, 107.9f, 11.5f, 500, strength * 0.65f, side = Paint.Align.RIGHT)
    val from = lineFrom(song)
    val wide = full - 2 * from
    val thick = if (drag >= 0) 9f else 5f
    rounded(c, from, 104 - thick / 2, wide, thick, thick / 2, ink(FAINT, strength))
    if (song.long > 0) {
      c.save()
      c.clipRect(from, 104 - thick / 2, from + wide * part(now / song.long.toFloat()), 104 + thick / 2)
      rounded(c, from, 104 - thick / 2, wide, thick, thick / 2, ink(Color.WHITE, strength))
      c.restore()
    }
    keysAt.forEachIndexed { i, x ->
      val k = if (press == i) 0.86f else 1f
      c.save()
      c.translate(x, 148f)
      c.scale(k, k)
      // One the player does not know now is there, but faint.
      val strength = if (a.keys.getOrNull(i)?.faint == true) strength * 0.35f else strength
      fill.color = ink(Color.WHITE, strength)
      line.color = fill.color
      when (i) {
        0 -> a.badge?.draw(c, photo, -13.5f, -13.5f, 27f, 7.6f, u, strength)
        1 -> triangles(c, 1.8f, -0.6f, -10.8f, 11f, 0.8f, 6.6f)
        2 -> if (song.on) {
          c.drawRoundRect(-9.6f, -12f, -2.6f, 12f, 2.2f, 2.2f, fill)
          c.drawRoundRect(2.6f, -12f, 9.6f, 12f, 2.2f, 2.2f, fill)
        } else triangles(c, 2.4f, -7f, 11f, 0f, 0f, 10.8f)
        3 -> triangles(c, 1.8f, 0.6f, 10.8f, -11f, -0.8f, 6.6f)
        4 -> {
          line.color = ink(Color.WHITE, strength * 0.85f)
          fill.color = line.color
          line.strokeWidth = 1.8f
          box.set(-9.6f, -9.96f, 9.6f, 9.24f)
          c.drawArc(box, 137.7f, 264.6f, false, line)
          box.set(-5.4f, -5.814f, 5.4f, 4.986f)
          c.drawArc(box, 139.4f, 261.2f, false, line)
          line.strokeWidth = 1.4f
          shape.reset()
          shape.moveTo(0f, 3.9f)
          shape.lineTo(4.6f, 9.3f)
          shape.lineTo(-4.6f, 9.3f)
          shape.close()
          c.drawPath(shape, fill)
          c.drawPath(shape, line)
        }
      }
      c.restore()
    }
  }

  /** One or two triangles with soft corners: each from its flat side to its point. */
  private fun triangles(c: Canvas, thick: Float, flat: Float, point: Float, flat2: Float, point2: Float, half: Float) {
    shape.reset()
    fun add(from: Float, to: Float) {
      shape.moveTo(from, -half)
      shape.lineTo(from, half)
      shape.lineTo(to, 0f)
      shape.close()
    }
    add(flat, point)
    if (flat2 != point2) add(flat2, point2)
    line.strokeWidth = thick
    c.drawPath(shape, fill)
    c.drawPath(shape, line)
  }

  /** The night sky of the call screen (Sky.tsx), for when there is no picture of it, and on the way to black. */
  private val glows by lazy {
    fun glow(x: Float, y: Float, r: Float, colour: Int) = RadialGradient(x, y, r, colour, colour and 0xFFFFFF, Shader.TileMode.CLAMP)
    listOf(glow(70f, 200f, 210f, 0xCC1E7BFF.toInt()), glow(340f, 410f, 200f, 0xB319B6D8.toInt()), glow(100f, 760f, 210f, 0x992747C9.toInt()))
  }
  private val sky = Paint(Paint.ANTI_ALIAS_FLAG)
  private val all = Rect()

  private fun soft(v: Float) = part(v).let { it * it * (3 - 2 * it) }

  /** The page in the pill, [w] wide and [h] tall now. */
  private fun page(c: Canvas, p: Page, w: Float, h: Float) {
    val night = soft((h - 134) / 260)
    if (p.app) {
      if (night > 0.004f) {
        fill.color = ink(p.colour, night)
        c.drawRect(0f, 0f, w, h, fill)
      }
    } else if (night > 0.004f) {
      fill.color = Color.argb((255 * night).toInt(), 6, 26, 51)
      c.drawRect(0f, 0f, w, h, fill)
      c.save()
      c.scale(w / 360, w / 360)
      for (one in glows) {
        sky.shader = one
        sky.alpha = (255 * night).toInt()
        c.drawRect(0f, 0f, 361f, h * 360 / max(1f, w) + 1, sky)
      }
      c.restore()
    }
    val shown = soft((h - 190) / 400)
    if (shown <= 0.004f) return
    val new = part(fresh.x)
    if (new < 1f) wore?.let { sheet(c, it, w, shown) }
    p.picture?.let { sheet(c, it, w, shown * new) }
  }

  private fun sheet(c: Canvas, picture: Bitmap, w: Float, strength: Float) {
    photo.alpha = (255 * strength).toInt()
    all.set(0, 0, picture.width, picture.height)
    box.set(0f, 0f, w, w * picture.height / picture.width)
    c.drawBitmap(picture, all, box, photo)
    photo.alpha = 255
  }

  /** What is laid under the page while the real one goes: the home screen as it was, or the dark; and all of it a little darker. */
  private fun under(c: Canvas) {
    val g = part(ground.x)
    if (g > 0.004f) {
      val picture = behind
      if (picture != null) {
        photo.alpha = (255 * g).toInt()
        all.set(0, 0, picture.width, picture.height)
        box.set(0f, 0f, screen, deep)
        c.drawBitmap(picture, all, box, photo)
        photo.alpha = 255
      } else {
        fill.color = Color.argb((255 * g).toInt(), 8, 8, 12)
        c.drawRect(0f, 0f, screen, deep, fill)
      }
    }
    // What the card of an app lay on before is not to grow dark at one blow.
    val dim = 0.45f * far * (1 - part(clear.x)) * (if (page?.app == true && ground.goal == 1f) g else 1f)
    if (dim <= 0.004f) return
    fill.color = Color.argb((255 * dim).toInt(), 0, 0, 0)
    c.drawRect(0f, 0f, screen + 1, deep + 1, fill)
  }

  /** The caller's picture: in its ring as long as that can be seen, then on its own way to the pill. */
  private fun face(c: Canvas, p: Page, w: Float, h: Float, strength: Float) {
    val face = p.face ?: return
    val m = soft(soft((h - 190) / 400) * 2.5f)
    if (p.app) {
      // In the middle of its page, as on the page an app opens with; all of the page itself hides it.
      val large = min(96f, w * 0.27f)
      val s = between(size.x, large, m)
      val seen = if (p.picture == null) 1f else 1 - soft((h - 190) / 400)
      face.draw(c, photo, between(ix.x, (w - large) / 2, m), between(iy.x, (h - large) / 2, m), s, between(corner.x, large * 0.24f, m), u, strength * seen)
      return
    }
    val at = p.at ?: return
    val x = between(ix.x, at.left * w, m)
    val y = between(iy.x, at.top * w, m)
    val s = between(size.x, at.width() * w, m)
    face.draw(c, photo, x, y, s, s / 2, u, strength)
  }

  /** [middle] and [mid]: where the camera is; [wide] and [tall]: the screen. */
  fun draw(c: Canvas, scale: Float, middle: Float, mid: Float, wide: Float, tall: Float) {
    deep = tall
    u = scale
    cx = middle
    top = mid - PILL_HALF
    screen = wide
    val p = puff.x
    val w = w.x + p * 7
    val h = h.x + p * 2.4f
    // As large as the screen it has the screen's own corners.
    val r = min(if (whole) r.x * soft((tall - h) / 60) else r.x, h / 2)
    val out = part(spread.x)
    val y = between(top, drop.x, out) - p * 1.2f
    // The camera may be a little beside the middle; the page is not.
    val cx = between(cx, screen / 2, out)
    val carried = page
    if (whole) under(c)
    val there = shown * (1 - part(clear.x))
    if (there <= 0.004f && !whole) return
    beside(c)
    if (there < 1f) c.saveLayerAlpha(cx - w / 2 - 4, y - 4, cx + w / 2 + 4, y + h + 4, (255 * there).toInt()) else c.save()
    c.translate(cx - w / 2, y)
    edge(c, 0f, 0f, w, h, r, if (whole) 1 - part(far * 6) else 1f)
    fill.color = Color.BLACK
    c.drawRoundRect(0f, 0f, w, h, r, r, fill)
    clip.reset()
    clip.addRoundRect(0f, 0f, w, h, r, r, Path.Direction.CW)
    c.clipPath(clip)
    if (carried != null) page(c, carried, w, h)
    val a = if (opened || pose == Pose.PAGE) card ?: first else first
    // The pill's own words, or the card's, are not to be seen on the page.
    val near = if (carried == null) 1f else if (fromCard) 1 - soft((h - 150) / 160) else 1 - soft((h - 32) / 40)
    // The call comes into the pill with its own time: nothing of what stood there before is to be seen beside the caller's picture.
    val other = carried != null && !carried.app && pose != Pose.PAGE && a?.call != true
    val on = if (other) 0f else part(on.x) * near
    val flown = carried?.face?.takeIf { carried.at != null || carried.app }
    if (a != null && on > 0.004f) {
      val q = part(swap.x)
      val old = if (opened) was ?: old else old
      if (q < 1f && old != null && old !== a) {
        val left = on * part(1 - q * 2)
        if (old.icon !== flown) icon(c, old, ix.x, iy.x, size.x, corner.x, left)
        sign(c, old, w, left)
      }
      val come = on * if (q < 1f) part(q * 1.6f - 0.6f) else 1f
      if (flown == null || a.icon !== flown) icon(c, a, ix.x, iy.x, size.x, corner.x, if (flown == null) come else 0f)
      sign(c, a, w, come)
      val k = late(body.x) * near
      if (k > 0.01f && (opened || body.x > 0.02f)) {
        c.save()
        c.translate(w / 2, (1 - k) * -10)
        c.scale(0.9f + 0.1f * k, 0.9f + 0.1f * k)
        c.translate(-full / 2, 0f)
        body(c, if (opened || pose == Pose.PAGE) a else closing ?: a, k)
        c.restore()
      }
    }
    if (carried != null) face(c, carried, w, h, 1f)
    c.restore()
    if (whole) rest(c)
    others(c)
  }

  /** The pill stands over the page, as it does over the real one. */
  private fun rest(c: Canvas) {
    val k = part(far * 3)
    if (k <= 0.004f || !stays) return
    val half = small.x / 2
    edge(c, cx - half, top, cx + half, top + TALL, TALL / 2, k * part(clear.x))
    fill.color = ink(Color.BLACK, k)
    c.drawRoundRect(cx - half, top, cx + half, top + TALL, TALL / 2, TALL / 2, fill)
    // And what stands in it goes on standing there. The call is on its page, and what runs beside it has its place; what comes out of the pill is back once that has filled the screen.
    val a = (if (page?.app == false) list.firstOrNull { !it.call } else first) ?: return
    val much = k * part(on.x) * if (a === card) part(clear.x) else 1f
    if (much <= 0.01f) return
    c.save()
    c.translate(cx - half, top)
    icon(c, a, 7.5f, 4.8f, 19.4f, 5.6f, much)
    sign(c, a, small.x, much, 0f)
    c.restore()
  }

  private fun light(high: Int, low: Int) = LinearGradient(0f, 0f, 0f, 1f, Color.argb(high, 255, 255, 255), Color.argb(low, 255, 255, 255), Shader.TileMode.CLAMP)
  private val thin = light(184, 118)
  private val strong = light(250, 200)
  private val lies = Matrix()
  private val rim = Paint(Paint.ANTI_ALIAS_FLAG)

  /**
   * The thin light line round something black, the brighter the higher: without it the pill can't be told from a dark
   * wallpaper. Drawn first, so that the black on top of it leaves only what is outside.
   */
  private fun edge(c: Canvas, l: Float, t: Float, r: Float, b: Float, round: Float, strength: Float) {
    if (strength <= 0.004f || look.edge == "off") return
    val much = look.edge == "strong"
    val out = if (much) PILL_EDGE + 0.75f else PILL_EDGE
    val light = if (much) strong else thin
    lies.setScale(1f, b - t)
    lies.postTranslate(0f, t)
    light.setLocalMatrix(lies)
    rim.shader = light
    rim.alpha = (255 * strength).toInt()
    c.drawRoundRect(l - out, t - out, r + out, b + out, round + out, round + out, rim)
  }

  /** The next one that runs, in a round one that comes out from under the pill. */
  private fun beside(c: Canvas) {
    val b = round.x
    val a = second ?: return
    if (b <= 0.01f || opened) return
    val k = between(0.55f, 1f, part(b)) * part(bar.x * 1.6f)
    if (k <= 0.02f) return
    c.save()
    c.translate(cx + small.x / 2 + between(-12f, 19.5f, b), top + 14.5f)
    c.scale(k, k)
    edge(c, -14.5f, -14.5f, 14.5f, 14.5f, 14.5f, 1f)
    fill.color = Color.BLACK
    c.drawCircle(0f, 0f, 14.5f, fill)
    val q = part(roundSwap.x) * part(b * 1.5f - 0.5f)
    if (a.part >= 0) {
      ring(c, 0f, 0f, 12.2f, 2f, a, q)
      icon(c, a, -7.4f, -7.4f, 14.8f, 4.3f, q)
    } else icon(c, a, -9.1f, -9.1f, 18.2f, 5.2f, q)
    c.restore()
  }

  private val otherOnes get() = list.filter { it !== card }.take(6)
  private fun rowAt(i: Int, n: Int) = cx + (i - (n - 1) / 2f) * 46

  /** The others that run, under the open card. */
  private fun others(c: Canvas) {
    val o = row.x
    val a = card ?: return
    if (o <= 0.01f) return
    val others = otherOnes
    val y = top + tall(a) + 10 + 19 - (1 - o) * 16
    others.forEachIndexed { i, other ->
      val k = between(0.6f, 1f, o)
      c.save()
      c.translate(rowAt(i, others.size), y)
      c.scale(k, k)
      edge(c, -19f, -19f, 19f, 19f, 19f, part(o))
      fill.color = ink(Color.BLACK, o)
      c.drawCircle(0f, 0f, 19f, fill)
      icon(c, other, -12f, -12f, 24f, 6.8f, part(o))
      c.restore()
    }
  }

  // ---- Touch: a tap opens, a swipe up or a tap beside the card closes it, the song's line can be pulled ----

  private enum class On { PILL, BODY, KEY, LINE, OTHER, BESIDE }
  private class Finger(val x: Float, val y: Float, val at: Long, val on: On, val which: Act? = null)

  private var finger: Finger? = null
  /** The button that is held down. */
  private var press = -1
  /** Where in the song the finger is, or -1. */
  private var drag = -1f

  /** Whether that point of the screen, in pixels, is the pill or the round one beside it. */
  fun covers(x: Float, y: Float): Boolean {
    if (list.isEmpty() || shy || pose == Pose.PAGE) return false
    val dx = x / u - cx
    if (y / u > top + h.x + 6) return false
    return abs(dx) <= w.x / 2 + 4 || (list.size > 1 && !opened && dx > 0 && dx < small.x / 2 + 38)
  }

  /** The pill gives a little under the finger. [x]: where that is, in pixels. */
  fun held(down: Boolean, x: Float = cx * u) {
    main.removeCallbacks(hold)
    if (opened || pose == Pose.PAGE || list.isEmpty()) return
    puff.go(if (down) -0.35f else 0f)
    // Where a tap opens the app itself, touch and hold opens the card.
    if (down && look.tap == "app" && !shy) {
      under = under(x)
      main.postDelayed(hold, HOLD_MS)
    }
    home.wake()
  }

  private var under: Act? = null
  private val hold = Runnable {
    finger = null
    puff.go(0f)
    home.felt()
    open(under)
  }

  /** What is under the finger: the one in the pill, or the one beside it. */
  private fun under(x: Float) = if (list.size > 1 && x / u - cx > small.x / 2 + 2) second else first

  /** A tap on the small pill, or on the round one beside it. */
  fun tap(x: Float) {
    held(false)
    if (opened || pose == Pose.PAGE || list.isEmpty()) return
    if (shy) {
      // On the lock screen there is no card, but the way back to a call.
      if (calls) list[0].open?.invoke()
      return
    }
    home.felt()
    val a = under(x)
    val way = a?.open
    if (look.tap == "app" && way != null) {
      if (!home.grows(a, true, way)) way()
    } else open(a)
  }

  /** The part of the screen it is to be touched in now, in pixels; null: all of it. */
  fun area(): RectF? {
    if (opened || pose == Pose.PAGE) return null
    val right = if (list.size > 1) small.goal / 2 + 38 else w.goal / 2
    return RectF((cx - w.goal / 2) * u, 0f, (cx + right) * u, (top + h.goal + 4) * u)
  }

  /** For who does not see it. */
  fun says(): String = list.joinToString(". ") { listOf(it.title, it.text, it.words()).filter(String::isNotEmpty).joinToString(", ") }

  fun touch(e: MotionEvent) {
    val x = e.rawX / u - (cx - full / 2)
    val y = e.rawY / u - top
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> down(x, y, e)
      MotionEvent.ACTION_MOVE -> move(x, y)
      MotionEvent.ACTION_UP -> up(x, y, e)
      MotionEvent.ACTION_CANCEL -> let {
        finger = null
        press = -1
        drag = -1f
        if (opened) go(Pose.CARD) else held(false)
      }
    }
    home.wake()
  }

  private fun down(x: Float, y: Float, e: MotionEvent) {
    val a = card
    if (!opened || a == null) {
      finger = Finger(x, y, e.eventTime, On.PILL)
      return held(true, e.rawX)
    }
    val others = otherOnes
    val on = others.indices.firstOrNull { hypot(rowAt(it, others.size) - (cx - full / 2) - x, tall(a) + 29 - y) < 23 }
    val key = when {
      a.music && y in 122f..176f -> keysAt.indices.minByOrNull { abs(keysAt[it] - x) }?.takeIf { abs(keysAt[it] - x) < 32 }
      !a.music -> places(a).indexOfFirst { x >= it.x && x <= it.x + it.wide && y >= it.y - 4 && y <= it.y + it.tall + 8 }.takeIf { it >= 0 }
      else -> null
    } ?: -1
    finger = when {
      row.goal > 0 && on != null -> Finger(x, y, e.eventTime, On.OTHER, others[on])
      x < -4 || x > full + 4 || y < -8 || y > tall(a) + 4 -> Finger(x, y, e.eventTime, On.BESIDE)
      key >= 0 -> Finger(x, y, e.eventTime, On.KEY)
      a.music && y in 86f..121f && (a.song?.long ?: 0) > 0 && a.song?.move != null -> Finger(x, y, e.eventTime, On.LINE)
      else -> Finger(x, y, e.eventTime, On.BODY)
    }
    press = if (finger?.on == On.KEY) key else -1
    if (finger?.on == On.LINE) pull(x)
  }

  private fun pull(x: Float) {
    val from = lineFrom(card?.song ?: return)
    drag = part((x - from) / (full - 2 * from))
  }

  private fun move(x: Float, y: Float) {
    val f = finger ?: return
    val a = card
    if (f.on == On.LINE) return pull(x)
    if (hypot(x - f.x, y - f.y) > 14) {
      press = -1
      main.removeCallbacks(hold)
    }
    if (!opened || a == null || f.on == On.BESIDE || f.on == On.OTHER) return
    val up = min(0f, y - f.y)
    h.go(tall(a) + up * 0.8f)
    w.go(full + up * 0.22f)
    body.go(max(0f, 1 + up / 120))
  }

  private fun up(x: Float, y: Float, e: MotionEvent) {
    val f = finger ?: return
    finger = null
    val key = press
    press = -1
    val far = y - f.y
    val still = hypot(x - f.x, far) < 9
    if (!opened) {
      held(false)
      if (still || far > 8) tap(e.rawX)
      return
    }
    val a = card ?: return
    when {
      f.on == On.LINE -> {
        pull(x)
        a.song?.let { it.move?.invoke((drag * it.long).toLong()) }
        drag = -1f
      }
      far < -34 || far / max(1L, e.eventTime - f.at) < -0.35f -> close()
      f.on == On.BESIDE -> close()
      f.on == On.OTHER -> if (still) {
        home.felt()
        open(f.which)
      }
      key >= 0 -> {
        home.felt()
        // Answered here, the call screen comes out of the card too.
        a.keys.getOrNull(key)?.let { if (!it.green || !a.rings || !home.grows(a, false, it.press)) it.press() }
      }
      // The top of the card is the way into the app.
      still && y < (if (a.music) 86 else 70) -> {
        val way = a.open
        if (way == null || !home.grows(a, true, way)) {
          close()
          way?.invoke()
        }
      }
      else -> go(Pose.CARD)
    }
  }

  private companion object {
    const val PILL = 108f
    const val TALL = 29f
    /** For the words, from the camera to the end of the pill. */
    const val ROOM = 34.5f
    const val CARD = 343f
    /** How long another song's cover takes to come. */
    const val TURN_MS = 260L
    const val HOLD_MS = 380L
    /** How quick a whole page is. */
    const val PAGE_WIDE = 12.5f
    const val PAGE_TALL = 11f
    const val FORGOTTEN_MS = 5000L
    /** The corners of a card of recent apps (RecentsView). */
    const val CARD_ROUND = 28f
    val FAINT = Color.argb(56, 255, 255, 255)
    val RING = Color.argb(66, 255, 255, 255)
    val KEY = Color.argb(38, 255, 255, 255)
    val PRESSED = Color.argb(64, 255, 255, 255)
    val RED = Color.rgb(255, 69, 58)
    val YELLOW = Color.rgb(255, 214, 10)
    val GREEN = Color.rgb(40, 178, 76)
  }
}
