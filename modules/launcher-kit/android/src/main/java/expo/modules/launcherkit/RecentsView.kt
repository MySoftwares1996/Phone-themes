package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.os.Bundle
import android.text.TextPaint
import android.text.TextUtils
import android.view.Choreographer
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeProvider
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sign

/** What can be done with one app, in the order of the phone's own menu. */
internal enum class Deed(val words: String) { FLOAT("Floating window"), SPLIT("Split View"), LOCK("Lock"), HIDE("Hide content"), INFO("App info"), MANAGE("Manage") }

/**
 * Recent apps, as they are seen and touched: a row of cards, the newest at the right as on the phone's own list, Close all
 * at the foot, and a menu for each app. A card thrown up is closed, one pulled down is locked. Everything moves on springs,
 * which a finger can take hold of or turn round at any moment. All sizes are in dp.
 */
@SuppressLint("ViewConstructor")
internal class RecentsView(context: Context, private val owner: Owner, private val corner: Float, private val pace: Float, private val haste: Float, private val calm: Boolean) :
  View(context), Choreographer.FrameCallback {

  /** Who does what is asked for here. */
  interface Owner {
    /** Beside the cards, or Back: home. */
    fun leave()
    /** A tap beside the cards, in pixels: the list goes, or what lies under it there is meant. */
    fun beside(x: Float, y: Float)
    fun open(app: Recent)
    fun closed(apps: List<Recent>)
    fun locked(app: Recent, on: Boolean)
    fun chosen(app: Recent, deed: Deed)
    /** The other half of the split screen. */
    fun paired(first: Recent, second: Recent)
    fun feel(kind: String)
    /** The first touch: it is really looked at. */
    fun touched()
    /** A card is pulled up or down, or its menu opens: soon something is to be done with that app. */
    fun nears()
    /** A tap on the home screen's picture, before the home screen itself is there: in pixels of the screen. */
    fun tapped(x: Float, y: Float)
  }

  inner class Card(val app: Recent) {
    val slot = Spring(0f, 13f * pace)
    /** Pulled up (less than nothing) or down. */
    val lift = Spring(0f, 15f * pace, 0.82f)
    val come = Spring(0f, 10.5f * pace)
    val lock = Spring(if (app.locked) 1f else 0f, 16f * pace, 0.62f)
    /** On its way off the list. */
    var gone = false
    var face = app.face?.let(::Face)
    private var fits = 0f
    /** Its name, as much of it as there is room for. */
    var title: CharSequence = ""
      get() {
        if (fits != cardW) { fits = cardW; field = TextUtils.ellipsize(app.label, name, cardW - 118, TextUtils.TruncateAt.END) }
        return field
      }
      private set
    val springs = listOf(slot, lift, come, lock)
  }

  private val d = resources.displayMetrics.density
  private val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
  private val letters = min(1.2f, resources.configuration.fontScale)
  private var wide = resources.displayMetrics.widthPixels / d
  private var tall = resources.displayMetrics.heightPixels / d
  /** The screen lies on its side: smaller cards, or their names and Close all would have no room. */
  private val lies get() = wide > tall
  private val share get() = if (lies) PART_LYING else PART
  private val cardW get() = wide * share
  private val cardH get() = tall * share
  private val top get() = max(tall * 0.134f, 52f)
  private val step get() = cardW + GAP
  private val pillY get() = top + cardH + (tall - top - cardH) * 0.44f

  val cards = mutableListOf<Card>()
  /** How far the row is pulled to the right, where the older ones come from. */
  private val scroll = Spring(0f, 12f * pace)
  /** How far the home screen has gone back: 0 as it is, 1 gone. */
  private val back = Spring(0f, 8.5f * pace)
  private val veil = Spring(0f, 11f * pace)
  private val foot = Spring(0f, 11f * pace)
  private val press = Spring(1f, 26f * pace, 0.7f)
  private val grow = Spring(0f, 12.5f * pace)
  private val menuOpen = Spring(0f, 17f * pace, 0.84f)
  private val said = Spring(0f, 14f * pace)
  /** How far an app has gone on its way home: 1 is small and gone. */
  private val away = Spring(0f, 11f * pace)
  private val springs = listOf(scroll, back, veil, foot, press, grow, menuOpen, said, away)

  /** The home screen as it was when the finger came down. */
  private var home: Bitmap? = null
  /** What lies behind it all: the wallpaper, soft and darker. */
  var ground: Bitmap? = null
    set(value) { field = value; invalidate() }
  var colours: IntArray = intArrayOf(Color.BLACK, Color.BLACK)
  /** The phone's own line at the foot, which this lies over: how wide, how thick and how far up. */
  var line: RectF? = null
  /** The card that fills the screen, or shrinks to a small window. */
  private var grown: Card? = null
  /** The icon that it comes out of, on the home screen. */
  private var origin: RectF? = null
  /** What an app without a picture looks like: its own colour, as far as it is known. */
  var page = 0
  /** So much at the top (dp) is left out: the bar there still lies under this, and is seen through the gap. */
  var gap = 0f
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }
  private var floats = false
  private var menu: Card? = null
  private var picking: Card? = null
  private var words = ""
  private var loaded = false
  /** Goes: no finger has a say any more. */
  var leaving = false
    private set

  private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val plain = Paint(Paint.ANTI_ALIAS_FLAG)
  private val name = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = StatusFont.of(context, 600); textSize = 16.5f * letters; color = Color.WHITE }
  private val text = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = StatusFont.of(context, 500) }
  private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
  private val box = RectF()
  private val all = Rect()
  private val path = Path()

  init {
    isFocusable = true
    isFocusableInTouchMode = true
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    if (android.os.Build.VERSION.SDK_INT >= 26) defaultFocusHighlightEnabled = false
  }

  // ---- What the owner says ----

  /** The home screen as a picture: at first nothing else is seen, and nothing has changed. */
  fun shows(picture: Bitmap) {
    if (origin == null && (loaded || leaving)) return
    home = picture
    invalidate()
  }
  val hasHome get() = home != null

  /** The app in front as it is on the screen: a finger pushes it up from the foot, and it becomes the first card. */
  private var pushed = false
  /** Under the finger it is the app itself, not yet a card of a list: its name comes with Close all, and never at a flick home. */
  private var unnamed: Card? = null

  /** [picture]: that app, point for point; none where Android gives none, or where it is not to be shown. */
  fun holds(app: Recent, picture: Bitmap?) {
    val card = Card(app)
    card.come.put(1f)
    if (picture != null) card.face = Face(picture)
    cards += card
    grown = card
    unnamed = card
    pushed = true
    grow.put(1f)
    veil.put(1f)
    back.put(1f)
    wake()
  }

  /** Its own picture, come after all: until now it was only what it had looked like a little while before. */
  fun wears(picture: Bitmap) {
    (grown ?: return).face = Face(picture)
    invalidate()
  }

  /** The finger is this far up, in dp. */
  fun follow(up: Float) {
    if (!pushed || leaving) return
    grow.go(1 - part((up - 6) / (tall * 0.3f)), 24f * pace)
    wake()
  }

  /** Not far enough: the app fills its screen again. */
  fun fillsAgain(then: () -> Unit) {
    leaving = true
    grow.go(1f, 17f * pace)
    whenAt({ grow.x > 0.99f }, then)
    wake()
  }

  /** On its way into the pill: it goes on up until the pill has it. */
  fun goesOn() {
    leaving = true
    shut()
    grow.go(min(grow.x, 0.5f), 13f * pace * haste)
    foot.go(0f)
    wake()
  }

  /** Where the app's card is now, in dp; it stays there. */
  fun stops(): RectF? {
    if (!pushed || grown == null) return null
    listOf(grow, scroll).forEach { it.put(it.x) }
    val g = part(grow.x)
    val x = wide / 2
    val y = top + cardH / 2
    return RectF(between(x - cardW / 2, 0f, g), between(y - cardH / 2, 0f, g), between(x + cardW / 2, wide, g), between(y + cardH / 2, tall, g))
  }

  /** The pill has it: only what lay behind it is still here. */
  fun handsOver() {
    grown?.come?.put(0f)
    away.put(1f)
    wake()
  }

  /**
   * A flick: the app grows small and goes, and the home screen comes from behind it. [picture]: what that looked like last. It is
   * there at once, and the real one, which takes its time to wake, comes to lie under it unseen.
   */
  fun goesHome(picture: Bitmap?) {
    leaving = true
    shut()
    away.go(1f, 11f * pace * haste)
    grown?.come?.go(0f, 9f * pace * haste)
    if (picture != null && !showsHomeAgain) {
      showsHomeAgain = true
      home = picture
      back.put(0.6f)
      back.go(0f, 11f * pace * haste)
    }
    cards.forEach { if (it !== grown) it.come.go(0f, 13f * pace) }
    foot.go(0f)
    wake()
  }

  /** The home screen begins to go back. */
  fun recede(to: Float = 1f) {
    if (home == null) veil.go(1f)
    back.go(to)
    wake()
  }

  /** Nothing is to be seen of what lies under it, from the first moment. */
  fun hides() {
    veil.put(1f)
    back.put(1f)
    wake()
  }

  /** The finger was lifted before it had rested: all is as it was. */
  fun comeBack(then: () -> Unit) {
    leaving = true
    back.go(0f, 15f * pace)
    foot.go(0f)
    cards.forEach { it.come.go(0f, 16f * pace) }
    if (home == null) veil.go(0f, 16f * pace)
    whenAt({ back.x < 0.01f && (home != null || veil.x < 0.01f) }, then)
    wake()
  }

  /** [rise]: they come up one after the other; else they are there at once, over the phone's own ones. */
  fun list(apps: List<Recent>, rise: Boolean) {
    loaded = true
    // The one that the finger has pushed up is there already, and goes to its place as the first.
    val before = grown?.takeIf { pushed }
    before?.let { cards.remove(it) }
    val same = before?.let { b -> apps.firstOrNull { it.name == b.app.name } }
    (listOfNotNull(same) + apps.filter { it !== same }).forEachIndexed { i, app ->
      val card = Card(app)
      card.slot.put(i * step)
      if (!rise) card.come.put(1f)
      if (app === same) {
        card.come.put(1f)
        before?.face?.let { if (!app.hidden) card.face = it }
        grown = card
        if (unnamed === before) unnamed = card
      }
      cards += card
    }
    if (before != null) {
      // No app of the list (a page of the phone's own): its picture goes.
      if (same == null) { before.gone = true; before.come.go(0f, 12f * pace); cards += before }
      grow.go(0f, 13f * pace)
      whenAt({ grow.x < 0.006f }) { if (grow.goal == 0f) { grown = null; pushed = false } }
    }
    if (rise) {
      veil.go(1f)
      cards.take(4).forEachIndexed { i, card -> postDelayed({ if (!leaving) { card.come.go(1f); wake() } }, i * 34L) }
      cards.drop(4).forEach { it.come.put(1f) }
      foot.go(1f)
    } else {
      veil.put(1f)
      foot.put(1f)
    }
    if (rise) recede() else back.put(1f)
    wake()
    whenLoaded?.let { then -> whenLoaded = null; postDelayed({ then() }, 60) }
    if (isAttachedToWindow) sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)
  }

  /** Closed here: a list that was read before that still has them. */
  private val closed = HashSet<String>()

  /** The older ones, read while the first came in. */
  fun more(apps: List<Recent>) {
    if (leaving || picking != null) return
    val here = cards.map { it.app.name }.toSet()
    var i = cards.count { !it.gone }
    apps.filter { it.name !in here && it.name !in closed }.forEach { app -> cards += Card(app).also { it.slot.put(i++ * step); it.come.put(1f) } }
    foot.go(1f)
    wake()
  }

  /** The cards sink, and what is behind shows again. */
  fun sink() {
    leaving = true
    shut()
    cards.forEach { if (!it.gone) it.come.go(0f, 13f * pace) }
    foot.go(0f, 16f * pace)
    said.go(0f)
    wake()
  }

  /** The way home while something is still being closed under this: a picture of the home screen comes forward. */
  fun showsHome(picture: Bitmap) {
    leaving = true
    showsHomeAgain = true
    shut()
    cards.forEach { if (!it.gone) it.come.go(0f, 13f * pace) }
    foot.go(0f, 16f * pace)
    said.go(0f)
    home = picture
    back.put(0.84f)
    back.go(0f, 11f * pace)
    wake()
  }
  var showsHomeAgain = false
    private set

  /** The dark behind goes too. */
  fun clear(then: () -> Unit) {
    home = null
    veil.go(0f, 13f * pace)
    whenAt({ veil.x < 0.012f && cards.all { it.come.x < 0.02f || it.gone } }, then)
    wake()
  }

  /** This card fills the screen. [then], once it does. */
  fun fill(card: Card, then: () -> Unit) {
    leaving = true
    shut()
    grown = card
    card.lift.go(0f)
    foot.go(0f, 18f * pace)
    said.go(0f)
    grow.go(1f)
    whenAt({ grow.x > 0.985f }, then)
    wake()
  }

  /** An app opened on the home screen: a card comes out of its icon and fills the screen, while the page behind goes back. */
  fun grow(app: Recent, from: RectF, then: () -> Unit) {
    leaving = true
    loaded = true
    origin = from
    val card = Card(app)
    card.come.put(1f)
    cards += card
    grown = card
    back.go(0.55f, 9f * pace * haste)
    grow.go(1f, 13f * pace * haste)
    whenAt({ grow.x > 0.985f }, then)
    wake()
  }

  /** It could not be opened after all. */
  fun goBack(then: () -> Unit) {
    back.go(0f, 15f * pace)
    grow.go(0f, 15f * pace)
    whenAt({ grow.x < 0.012f && back.x < 0.012f }, then)
    wake()
  }

  /** It becomes a small window, until the real one is there. */
  fun shrink(card: Card) {
    leaving = true
    shut()
    floats = true
    grown = card
    foot.go(0f, 18f * pace)
    grow.go(1f, 14f * pace)
    wake()
  }

  /** The small window did not come: the card is one of the others again. */
  fun again() {
    leaving = false
    grow.go(0f)
    foot.go(1f)
    whenAt({ grow.x < 0.01f }) { grown = null; floats = false }
    wake()
  }

  /** Now the app for the other half is to be tapped. */
  fun pick(first: Card) {
    shut()
    picking = first
    first.gone = true
    first.lift.go(-(top + cardH) * 1.05f, 9f * pace)
    settle()
    say("Tap the app for the other half", 60_000)
  }

  fun say(what: String, time: Long = 2200) {
    words = what
    said.go(1f)
    wake()
    removeCallbacks(quiet)
    postDelayed(quiet, time)
  }
  private val quiet = Runnable { said.go(0f); wake() }

  fun cardOf(app: Recent) = cards.firstOrNull { it.app === app }

  // ---- Movement ----

  private class Wait(val met: () -> Boolean, val then: () -> Unit)
  private val waits = mutableListOf<Wait>()
  private fun whenAt(met: () -> Boolean, then: () -> Unit) { waits += Wait(met, then) }

  private var last = 0L
  private var running = false

  private fun wake() {
    invalidate()
    if (running || !isAttachedToWindow) return
    running = true
    last = 0L
    Choreographer.getInstance().postFrameCallback(this)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    wake()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    Choreographer.getInstance().removeFrameCallback(this)
    running = false
    waits.clear()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    if (w <= 0 || h <= 0) return
    val was = step
    wide = w / d
    tall = h / d
    if (was == step) return
    // The screen turned: the same cards, laid anew.
    val at = scroll.goal / was
    cards.filter { !it.gone }.forEachIndexed { i, c -> c.slot.put(i * step) }
    scroll.put(at * step)
    if (oldw > 0) menuOpen.put(0f)
    wake()
  }

  override fun doFrame(now: Long) {
    running = false
    val dt = if (last == 0L) 1 / 120f else min((now - last) / 1e9f, MOST_STEP)
    last = now
    var moves = false
    for (s in springs) if (s.step(dt, calm)) moves = true
    for (c in cards) for (s in c.springs) if (s.step(dt, calm)) moves = true
    cards.removeAll { it.gone && it !== picking && (it.lift.x < -(top + cardH) || it.come.goal == 0f && it.come.x < 0.01f && it !== grown) }
    if (home != null && back.x > 0.995f) home = null
    invalidate()
    val met = waits.filter { !moves || it.met() }
    waits.removeAll(met)
    met.forEach { it.then() }
    if ((moves || waits.isNotEmpty()) && isAttachedToWindow && !running) {
      running = true
      Choreographer.getInstance().postFrameCallback(this)
    }
  }

  private val here get() = cards.filter { !it.gone }
  private fun centre() = (scroll.goal / step).roundToInt().coerceIn(0, max(0, here.size - 1))

  /** Everyone goes to a place of their own, side by side. */
  private fun settle() {
    here.forEachIndexed { i, c -> c.slot.go(i * step) }
    scroll.go(centre() * step)
    wake()
  }

  /** Off the list it flies, as fast as the finger threw it. */
  private fun throwOut(card: Card, speed: Float) {
    card.gone = true
    card.lift.speed = min(speed, -900f)
    card.lift.go(-(top + cardH) * 1.12f, 8.5f * pace)
  }

  private fun close(gone: List<Card>, speed: Float) {
    if (gone.isEmpty()) return
    gone.forEach { closed += it.app.name }
    owner.closed(gone.map { it.app })
    val middle = centre()
    val order = here.withIndex().filter { it.value in gone }.sortedBy { abs(it.index - middle) }.map { it.value }
    order.forEachIndexed { i, c ->
      if (i == 0) throwOut(c, speed) else {
        // Out of sight they go at once; the others one after the other.
        if (i < 3) postDelayed({ throwOut(c, speed); settle() }, i * 60L) else { c.gone = true; c.come.put(0f); c.lift.put(-(top + cardH) * 2) }
      }
    }
    if (order.size == 1) feel("done")
    postDelayed({
      settle()
      if (here.isEmpty()) {
        foot.go(0f)
        owner.leave()
      }
    }, if (order.size == 1) 30L else 90L + 60L * min(order.size, 3))
    settle()
    sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)
  }

  fun closeAll() {
    val gone = here.filter { !it.app.locked }
    if (gone.isEmpty()) return
    feel("done")
    close(gone, -1300f)
  }

  private fun lock(card: Card, on: Boolean) {
    card.app.locked = on
    card.lock.go(if (on) 1f else 0f)
    feel(if (on) "on" else "off")
    owner.locked(card.app, on)
    say(if (on) "Locked: Close all keeps it" else "Unlocked")
    foot.go(1f)
  }

  private fun feel(kind: String) = owner.feel(kind)

  // ---- The menu ----

  private fun choices(card: Card) = Deed.entries.map { deed ->
    deed to when (deed) {
      Deed.LOCK -> if (card.app.locked) "Unlock" else "Lock"
      Deed.HIDE -> if (card.app.hidden) "Show content" else "Hide content"
      else -> deed.words
    }
  }
  private val menuW = 232f
  private val rowH get() = min(50f, (tall - 65) / 6)
  private val menuH get() = 6 * rowH + 25f
  private fun menuAt(card: Card): RectF {
    val right = min(wide - 14, placeOf(card).first + cardW / 2)
    val from = min(top + 2, tall - menuH - 16)
    return RectF(right - menuW, from, right, from + menuH)
  }
  /** The top of a row, after the line below the first two. */
  private fun rowTop(i: Int) = 8f + i * rowH + if (i > 1) 9f else 0f

  private fun show(card: Card) {
    if (leaving || picking != null) return
    owner.nears()
    menu = card
    menuOpen.go(1f)
    wake()
    sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)
  }

  private fun shut(): Boolean {
    if (menuOpen.goal == 0f) return false
    menuOpen.go(0f, 21f * pace)
    wake()
    sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)
    return true
  }

  private fun choose(card: Card, deed: Deed) {
    shut()
    when (deed) {
      Deed.LOCK -> lock(card, !card.app.locked)
      Deed.HIDE -> {
        card.app.hidden = !card.app.hidden
        if (card.app.hidden) card.face = null
        feel(if (card.app.hidden) "on" else "off")
        owner.chosen(card.app, deed)
        say(if (card.app.hidden) "Content hidden" else "Content shown from now on")
      }
      else -> {
        feel("tap")
        owner.chosen(card.app, deed)
      }
    }
    invalidate()
  }

  /** Back: the menu first, then the list. */
  fun backOut() {
    if (leaving || shut()) return
    if (picking != null) return unpick()
    owner.leave()
  }

  private fun unpick() {
    val first = picking ?: return
    picking = null
    first.gone = false
    first.lift.go(0f, 13f * pace)
    said.go(0f)
    settle()
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (event.keyCode != KeyEvent.KEYCODE_BACK && event.keyCode != KeyEvent.KEYCODE_ESCAPE) return super.dispatchKeyEvent(event)
    if (event.action == KeyEvent.ACTION_UP && !event.isCanceled) backOut()
    return true
  }

  // ---- The finger ----

  private enum class Way { NONE, ROW, CARD }
  private var way = Way.NONE
  private var downX = 0f
  private var downY = 0f
  private var from = 0f
  private var held: Card? = null
  private var pressed = -1
  private var onPill = false
  private var past = false
  private var middle = 0
  private var idle = false
  private var tracker: VelocityTracker? = null

  /** Where a card's middle is, and how near it is to the middle of the screen (0) or beside it (1 and more). */
  private fun placeOf(card: Card): Pair<Float, Float> {
    val x = wide / 2 - card.slot.x + scroll.x
    return x to abs(x - wide / 2) / step
  }

  private fun cardAt(x: Float, y: Float): Card? = if (y < top - 52 || y > top + cardH) null else here.firstOrNull { c ->
    val (at, off) = placeOf(c)
    abs(x - at) < cardW / 2 * (1 - SMALLER * min(off, 1f)) && (y > top || off < 0.4f)
  }

  private fun pillHit(x: Float, y: Float) = foot.goal == 1f && picking == null && here.any { !it.app.locked } && abs(x - wide / 2) < 84 && abs(y - pillY) < 32

  private val holding = Runnable {
    val card = held ?: return@Runnable
    if (way != Way.NONE || leaving) return@Runnable
    held = null
    way = Way.CARD
    idle = true
    feel("hold")
    show(card)
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(e: MotionEvent): Boolean {
    if (leaving && showsHomeAgain && e.actionMasked == MotionEvent.ACTION_UP && e.eventTime - e.downTime < 350) owner.tapped(e.rawX, e.rawY)
    if (!leaving && !loaded) soon(e)
    if (leaving || !loaded) return true
    val x = e.x / d
    val y = e.y / d
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        owner.touched()
        tracker?.recycle()
        tracker = VelocityTracker.obtain()
        tracker?.addMovement(e)
        downX = x
        downY = y
        way = Way.NONE
        idle = false
        past = false
        pressed = -1
        if (menuOpen.goal > 0f) {
          idle = true
          menu?.let { card ->
            val at = menuAt(card)
            if (at.contains(x, y)) pressed = (0..5).firstOrNull { y - at.top in rowTop(it)..(rowTop(it) + rowH) } ?: -1
            else shut()
          }
          invalidate()
          return true
        }
        // Taken hold of as it moves.
        if (abs(scroll.speed) > 8f) scroll.put(scroll.x)
        from = scroll.x
        middle = centre()
        held = cardAt(x, y)
        onPill = pillHit(x, y)
        if (onPill) { press.go(0.94f); owner.nears(); wake() }
        else if (held != null) postDelayed(holding, HOLD_MS)
      }
      MotionEvent.ACTION_MOVE -> {
        tracker?.addMovement(e)
        if (idle) {
          val at = menu?.takeIf { menuOpen.goal > 0f }?.let(::menuAt)
          if (pressed >= 0 && (at == null || !at.contains(x, y))) { pressed = -1; invalidate() }
          return true
        }
        val dx = x - downX
        val dy = y - downY
        if (way == Way.NONE && max(abs(dx), abs(dy)) > SLOP) {
          removeCallbacks(holding)
          if (onPill) { onPill = false; press.go(1f) }
          way = if (abs(dy) > abs(dx) * 1.15f && held != null && placeOf(held!!).second < 0.6f && picking == null) Way.CARD else Way.ROW
          if (way == Way.CARD) owner.nears()
          // No jump by the way the finger had to go first. What is beyond that was a quick pull that a busy phone told of in one
          // step: it counts, or a card pulled down to be unlocked stayed locked.
          downX += dx.coerceIn(-SLOP, SLOP)
          downY += dy.coerceIn(-SLOP, SLOP)
          from = scroll.x
          if (way == Way.CARD) pull(held!!, y - downY) else row(x - downX)
        } else if (way == Way.ROW) row(x - downX)
        else if (way == Way.CARD) held?.let { pull(it, y - downY) }
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        removeCallbacks(holding)
        tracker?.addMovement(e)
        tracker?.computeCurrentVelocity(1000)
        val vx = (tracker?.xVelocity ?: 0f) / d
        val vy = (tracker?.yVelocity ?: 0f) / d
        tracker?.recycle()
        tracker = null
        val lifted = e.actionMasked == MotionEvent.ACTION_UP
        press.go(1f)
        when {
          idle -> if (lifted && pressed >= 0) menu?.let { choose(it, Deed.entries[pressed]) }
          way == Way.ROW -> let(vx)
          way == Way.CARD -> held?.let { drop(it, if (lifted) vy else 0f, lifted) }
          !lifted -> {}
          onPill -> closeAll()
          else -> tapped(x, y)
        }
        pressed = -1
        onPill = false
        held = null
        way = Way.NONE
        wake()
      }
    }
    return true
  }

  private var soonAt: Pair<Float, Float>? = null
  /** A tap on a card that is seen already while the others are still to come: it counts, as soon as they are there. */
  private fun soon(e: MotionEvent) {
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> soonAt = e.x / d to e.y / d
      MotionEvent.ACTION_UP -> {
        val (x, y) = soonAt ?: return
        soonAt = null
        if (e.eventTime - e.downTime > HOLD_MS || max(abs(e.x / d - x), abs(e.y / d - y)) > SLOP) return
        val asked = e.eventTime
        whenLoaded = { if (!leaving && android.os.SystemClock.uptimeMillis() - asked < SOON_MS) { if (pillHit(x, y)) closeAll() else if (cardAt(x, y) != null) tapped(x, y) } }
      }
      MotionEvent.ACTION_CANCEL -> soonAt = null
    }
  }
  private var whenLoaded: (() -> Unit)? = null

  /** The row goes along with the finger, and softly less at its ends. */
  private fun row(dx: Float) {
    val most = max(0, here.size - 1) * step
    val to = from + dx
    scroll.put(when {
      to < 0 -> -soft(-to)
      to > most -> most + soft(to - most)
      else -> to
    })
    val now = (scroll.x / step).roundToInt()
    if (now != middle && now in here.indices) {
      middle = now
      feel("tick")
    }
    wake()
  }

  private fun soft(over: Float) = 96f * (1 - 1 / (over * 0.55f / 96f + 1))

  private fun let(speed: Float) {
    val most = max(0, here.size - 1)
    val at = scroll.x / step
    // As far as it was thrown: one card with a small push, several with a strong one.
    var to = (at + speed * 0.16f / step).roundToInt()
    if (to == (from / step).roundToInt() && abs(speed) > 260) to += sign(speed).toInt()
    scroll.speed = speed
    scroll.go(to.coerceIn(0, most) * step)
    wake()
  }

  private fun pull(card: Card, dy: Float) {
    val y = when {
      dy < 0 && card.app.locked -> -soft(-dy)
      dy < 0 -> dy
      else -> 118f * (1 - 1 / (dy * 0.62f / 118f + 1))
    }
    card.lift.put(y)
    val now = if (dy < 0) !card.app.locked && -y > cardH * FAR else y > LOCK_AT
    if (now != past) {
      past = now
      feel(if (now) "past" else "back")
    }
    wake()
  }

  private fun drop(card: Card, speed: Float, lifted: Boolean) {
    card.lift.speed = speed
    val y = card.lift.x
    when {
      lifted && !card.app.locked && (y < -cardH * FAR && speed < 500 || y < -14 && speed < -620) -> close(listOf(card), speed)
      lifted && y > LOCK_AT && speed > -500 -> {
        lock(card, !card.app.locked)
        card.lift.go(0f)
      }
      else -> {
        if (lifted && card.app.locked && y < -20) {
          feel("no")
          card.lock.speed = 9f
          say("Locked. Pull it down to unlock")
        }
        card.lift.go(0f)
      }
    }
    wake()
  }

  private fun tapped(x: Float, y: Float) {
    val card = cardAt(x, y)
    when {
      card == null -> if (picking != null) unpick() else owner.beside(x * d, y * d)
      picking != null -> owner.paired(picking!!.app, card.app)
      // Its name and the three dots.
      y < top - 6 -> { feel("tap"); show(card) }
      placeOf(card).second > 0.5f && !x.inside(card) -> scroll.go(here.indexOf(card) * step)
      else -> owner.open(card.app)
    }
    wake()
  }
  /** One beside the middle one is opened too, as on the phone's own list, when enough of it is seen to be meant. */
  private fun Float.inside(card: Card) = abs(this - placeOf(card).first) < cardW / 2

  // ---- What is drawn ----

  private var shadeOf = 0f
  private var shaded: Bitmap? = null
  private val shade: Bitmap get() = shaded?.takeIf { shadeOf == cardW } ?: cast().also { shaded = it; shadeOf = cardW }
  private fun cast(): Bitmap {
    val k = 0.25f
    return Bitmap.createBitmap(((cardW + 80) * k).toInt().coerceAtLeast(1), ((cardH + 80) * k).toInt().coerceAtLeast(1), Bitmap.Config.ALPHA_8).also {
      Canvas(it).drawRoundRect(40 * k, 40 * k, (40 + cardW) * k, (40 + cardH) * k, ROUND * k, ROUND * k, Paint(Paint.ANTI_ALIAS_FLAG).apply { maskFilter = BlurMaskFilter(20 * k, BlurMaskFilter.Blur.NORMAL) })
    }
  }

  private fun ink(colour: Int, strength: Float) = Color.argb((Color.alpha(colour) * part(strength)).toInt(), Color.red(colour), Color.green(colour), Color.blue(colour))

  override fun onDraw(canvas: Canvas) {
    canvas.save()
    canvas.scale(d, d)
    if (gap > 0f) canvas.clipRect(0f, gap, wide, tall)
    val under = if (home != null) 1f else part(veil.x)
    if (under > 0f) {
      val g = ground
      paint.shader = null
      if (g != null) {
        paint.color = Color.BLACK
        paint.alpha = (255 * under).toInt()
        box.set(0f, 0f, wide, tall)
        canvas.drawBitmap(g, null, box, paint)
        paint.alpha = 255
      } else {
        plain.shader = android.graphics.LinearGradient(0f, 0f, 0f, tall, colours.first(), colours.last(), android.graphics.Shader.TileMode.CLAMP)
        plain.alpha = (255 * under).toInt()
        canvas.drawRect(0f, 0f, wide, tall, plain)
        plain.shader = null
      }
    }
    home?.let { drawHome(canvas, it) }
    val g = part(grow.x)
    cards.asReversed().forEach { if (it !== grown) drawCard(canvas, it, 1 - part(g * 1.7f)) }
    if (loaded && here.isEmpty() && picking == null) drawNone(canvas, part(foot.x))
    drawPill(canvas, 1 - part(g * 2))
    drawSaid(canvas)
    if (!pushed) drawLine(canvas, Color.WHITE, 1 - g)
    grown?.let { drawCard(canvas, it, 1f) }
    // Over a light page the phone's line is dark.
    if (pushed) drawLine(canvas, if (g > 0.86f && light(page)) 0xFF1B1B1F.toInt() else Color.WHITE, 1 - part(away.x * 2))
    menu?.let { drawMenu(canvas, it) }
    canvas.restore()
  }

  private fun drawLine(canvas: Canvas, colour: Int, strength: Float) = line?.let {
    plain.color = ink(colour, 0.92f * (if (home != null) 1f else part(veil.x)) * strength)
    canvas.drawRoundRect(it, it.height() / 2, it.height() / 2, plain)
  }
  private fun light(c: Int) = if (c == 0) !night else (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000 > 140

  /** The home screen goes back a little and melts into the soft picture of its wallpaper. */
  private fun drawHome(canvas: Canvas, picture: Bitmap) {
    val b = part(back.x)
    // Gone before the cards are fully there: the two were seen through each other for a fifth of a second.
    val a = 1 - part((b - 0.06f) / 0.46f)
    paint.shader = null
    paint.color = Color.BLACK
    paint.alpha = (255 * a * a * (3 - 2 * a)).toInt()
    if (b < 0.001f) {
      // Point for point: nothing is to be seen of the change.
      canvas.save()
      canvas.scale(1 / d, 1 / d)
      all.set(0, 0, width, height)
      canvas.drawBitmap(picture, null, all, paint)
      canvas.restore()
    } else {
      val s = 1 - 0.1f * b
      canvas.save()
      canvas.translate(wide / 2 * (1 - s), tall / 2 * (1 - s) - 10 * b)
      canvas.scale(s, s)
      box.set(0f, 0f, wide, tall)
      canvas.drawBitmap(picture, null, box, paint)
      canvas.restore()
    }
    paint.alpha = 255
  }

  private fun drawCard(canvas: Canvas, c: Card, strength: Float) {
    val come = part(c.come.x)
    val a0 = come * strength
    if (a0 <= 0.004f) return
    val (x0, off) = placeOf(c)
    if (abs(x0 - wide / 2) > wide / 2 + cardW) return
    val g = if (c === grown) part(grow.x) else 0f
    val near = min(off, 1f)
    val up = c.lift.x
    val size = (1 - SMALLER * near) * (0.9f + 0.1f * come) * (if (up < 0) 1 + up / tall * 0.10f else 1f)
    val w = cardW * size
    val h = cardH * size
    val y0 = top + cardH / 2 + (1 - come) * RISE + up
    val at = box
    at.set(x0 - w / 2, y0 - h / 2, x0 + w / 2, y0 + h / 2)
    var a = a0 * if (up < 0) 1 - 0.7f * part(-up / (top + cardH)) else 1f
    var round = ROUND
    if (floats && g > 0f) {
      // A small window, a little above the middle.
      val fw = wide * 0.56f
      val fh = fw * 1.55f
      at.set(between(at.left, (wide - fw) / 2, g), between(at.top, tall * 0.17f, g), between(at.right, (wide + fw) / 2, g), between(at.bottom, tall * 0.17f + fh, g))
      round = between(ROUND, 18f, g)
    } else if (g > 0f) {
      at.set(between(at.left, 0f, g), between(at.top, 0f, g), between(at.right, wide, g), between(at.bottom, tall, g))
      round = if (pushed) between(ROUND, 0f, part((g - 0.93f) / 0.07f)) else between(ROUND, 0f, part((g - 0.55f) / 0.45f))
    }
    val icon = origin
    // As the icon itself: its own shape, and nothing around it.
    if (icon != null) {
      at.set(between(icon.left, 0f, g), between(icon.top, 0f, g), between(icon.right, wide, g), between(icon.bottom, tall, g))
      round = between(icon.width() * corner, 34f, part(g * 1.6f)) * (1 - part((g - 0.72f) / 0.28f))
      a *= part(g * 14)
    }
    if (c === grown && away.x > 0f) {
      val k = 1 - 0.62f * part(away.x)
      val (mx, my) = at.centerX() to at.centerY() + 40 * part(away.x)
      val (hw, hh) = at.width() / 2 * k to at.height() / 2 * k
      at.set(mx - hw, my - hh, mx + hw, my + hh)
      round = max(round, 30f * part(away.x * 4))
    }
    // Its shadow.
    paint.shader = null
    paint.color = ink(Color.BLACK, 0.34f * a * (1 - g) * if (icon != null) part(g * 5) else 1f)
    if (g < 0.98f) {
      val k = at.width() / cardW
      canvas.drawBitmap(shade, null, RectF(at.left - 40 * k, at.top - 34 * k, at.right + 40 * k, at.bottom + 46 * k), paint)
    }
    val face = c.face
    if (face != null) {
      paint.color = Color.BLACK
      paint.alpha = (255 * a).toInt()
      face.draw(canvas, paint, at, round)
      paint.alpha = 255
    } else {
      plain.color = ink(if (page != 0) page else if (night) 0xFF1C1C1F.toInt() else 0xFFF4F4F7.toInt(), a)
      canvas.drawRoundRect(at, round, round, plain)
      val i = if (icon != null) between(icon.width() * 0.6f, 96f, g) else 76f * at.width() / cardW * (1 - 0.25f * g)
      val y = at.centerY() - if (c.app.hidden) 16 * (1 - g) else 0f
      c.app.icon?.draw(canvas, paint, at.centerX() - i / 2, y - i / 2, i, i * corner, d, a)
      if (c.app.hidden) {
        text.textSize = 14f * letters
        text.color = ink(if (night) 0xFFB9B9C0.toInt() else 0xFF5C5C66.toInt(), a * (1 - g))
        text.textAlign = Paint.Align.CENTER
        canvas.drawText("Content hidden", at.centerX(), y + 72, text)
      }
    }
    if (icon != null) {
      // The icon melts into its page.
      val s = at.width()
      c.app.icon?.draw(canvas, paint, at.left, at.top + (at.height() - s) * g * 0.35f, s, round, d, 1 - part(g / 0.3f))
      return
    }
    val dim = 0.26f * near * (1 - g)
    if (dim > 0.01f) {
      plain.color = ink(Color.BLACK, dim * a)
      canvas.drawRoundRect(at, round, round, plain)
    }
    // Over it, where the name stays while the card is pulled down: the lock that this closes or opens.
    val head = a0 * (1 - part(near * 2.3f)) * (1 - part(g * 2.4f)) * (if (up < 0) 1 - part(-up / 150f) else 1f) *
      if (c === unnamed) part(foot.x) else 1f
    if (c === unnamed && foot.x > 0.98f) unnamed = null
    if (up > 2 && c === held || up > 8) drawLock(canvas, c, x0, up, a0 * (1 - g))
    if (head > 0.01f) drawHead(canvas, c, x0, (if (up < 0) up else 0f) + (1 - come) * RISE, head)
  }

  private fun drawHead(canvas: Canvas, c: Card, x0: Float, dy: Float, a: Float) {
    val left = x0 - cardW / 2 + 4
    val y = top - 32 + dy
    c.app.icon?.draw(canvas, paint, left, y - 18, 36f, 36 * corner, d, a)
    name.color = ink(Color.WHITE, a)
    canvas.drawText(c.title, 0, c.title.length, left + 46, y + name.textSize * 0.35f, name)
    val l = c.lock.x
    if (l > 0.02f) {
      val x = left + 46 + name.measureText(c.title, 0, c.title.length) + 15
      padlock(canvas, x, y - 0.5f, 15f * l, 1f, ink(Color.WHITE, a * part(l)))
    }
    plain.color = ink(Color.WHITE, a)
    for (k in -1..1) canvas.drawCircle(x0 + cardW / 2 - 12, y + k * 6.2f, 1.9f, plain)
  }

  /** Grows in the room above the card; white, and shut, once it is far enough. */
  private fun drawLock(canvas: Canvas, c: Card, x0: Float, up: Float, a: Float) {
    val near = part(up / LOCK_AT)
    val done = up >= LOCK_AT
    val y = top + up / 2 - 3
    val s = 0.55f + 0.45f * near
    val shut = c.app.locked != done
    val word = if (c.app.locked) "Unlock" else "Lock"
    text.textSize = 14.5f * letters
    text.textAlign = Paint.Align.LEFT
    val w = 42 + text.measureText(word) + 14
    canvas.save()
    canvas.translate(x0, y)
    canvas.scale(s, s)
    plain.color = if (done) ink(Color.WHITE, a * near) else ink(Color.WHITE, 0.24f * a * near)
    canvas.drawRoundRect(-w / 2, -17f, w / 2, 17f, 17f, 17f, plain)
    val colour = ink(if (done) 0xFF16161A.toInt() else Color.WHITE, a * near)
    padlock(canvas, -w / 2 + 22, 0f, 17f, if (shut) 1f else 0f, colour)
    text.color = colour
    canvas.drawText(word, -w / 2 + 38, text.textSize * 0.35f, text)
    canvas.restore()
  }

  /** [shut]: 1 closed, 0 open. */
  private fun padlock(canvas: Canvas, x: Float, y: Float, size: Float, shut: Float, colour: Int) {
    val u = size / 16f
    plain.color = colour
    canvas.drawRoundRect(x - 5.6f * u, y - 0.8f * u, x + 5.6f * u, y + 7.4f * u, 2.2f * u, 2.2f * u, plain)
    stroke.color = colour
    stroke.strokeWidth = 1.7f * u
    path.rewind()
    val o = (1 - shut) * 3.2f * u
    path.moveTo(x - 3.4f * u, y - 0.8f * u)
    path.lineTo(x - 3.4f * u, y - 3.6f * u - o)
    path.arcTo(x - 3.4f * u, y - 7f * u - o, x + 3.4f * u, y - 0.2f * u - o, 180f, 180f, false)
    if (shut > 0.5f) path.lineTo(x + 3.4f * u, y - 0.8f * u)
    canvas.drawPath(path, stroke)
  }

  private fun drawPill(canvas: Canvas, strength: Float) {
    val a = part(foot.x) * strength * if (picking != null || here.none { !it.app.locked }) 0f else 1f
    if (a <= 0.01f) return
    text.textSize = 16f * letters
    text.textAlign = Paint.Align.CENTER
    val w = text.measureText("Close all") + 52
    val y = pillY + (1 - part(foot.x)) * 26
    canvas.save()
    canvas.translate(wide / 2, y)
    canvas.scale(press.x, press.x)
    plain.color = ink(Color.WHITE, 0.2f * a)
    canvas.drawRoundRect(-w / 2, -24f, w / 2, 24f, 24f, 24f, plain)
    stroke.strokeWidth = 0.8f
    stroke.color = ink(Color.WHITE, 0.26f * a)
    canvas.drawRoundRect(-w / 2 + 0.4f, -23.6f, w / 2 - 0.4f, 23.6f, 23.6f, 23.6f, stroke)
    text.color = ink(Color.WHITE, a)
    canvas.drawText("Close all", 0f, text.textSize * 0.35f, text)
    canvas.restore()
  }

  /** One line over Close all: what was done just now. */
  private fun drawSaid(canvas: Canvas) {
    val a = part(said.x)
    if (a <= 0.01f || words.isEmpty()) return
    text.textSize = 14f * letters
    text.textAlign = Paint.Align.CENTER
    val w = text.measureText(words) + 36
    val y = if (picking != null) top - 34 else top + cardH - 30 + (1 - a) * 10
    plain.color = ink(0xFF17171B.toInt(), 0.86f * a)
    canvas.drawRoundRect(wide / 2 - w / 2, y - 18, wide / 2 + w / 2, y + 18, 18f, 18f, plain)
    text.color = ink(Color.WHITE, a)
    canvas.drawText(words, wide / 2, y + text.textSize * 0.35f, text)
  }

  private fun drawNone(canvas: Canvas, a: Float) {
    text.textAlign = Paint.Align.CENTER
    text.textSize = 17f * letters
    text.color = ink(Color.WHITE, a)
    canvas.drawText("No recent apps", wide / 2, tall * 0.46f, text)
    text.textSize = 14f * letters
    text.color = ink(Color.WHITE, 0.75f * a)
    canvas.drawText("Tap anywhere to go back", wide / 2, tall * 0.46f + 26, text)
  }

  private fun drawMenu(canvas: Canvas, card: Card) {
    val m = menuOpen.x
    if (m <= 0.01f) {
      if (menuOpen.goal == 0f) menu = null
      return
    }
    plain.color = ink(Color.BLACK, 0.28f * part(m))
    canvas.drawRect(0f, 0f, wide, tall, plain)
    val at = menuAt(card)
    canvas.save()
    // Out of the three dots.
    val s = 0.5f + 0.5f * m
    canvas.scale(s, s, at.right - 12, at.top - 26)
    val a = part(m * 1.35f)
    plain.color = ink(if (night) 0xFF2A2A2E.toInt() else Color.WHITE, a)
    canvas.drawRoundRect(at, 24f, 24f, plain)
    val colour = ink(if (night) Color.WHITE else 0xFF111114.toInt(), a)
    choices(card).forEachIndexed { i, (deed, label) ->
      val y = at.top + rowTop(i) + rowH / 2
      if (i == pressed) {
        plain.color = ink(if (night) Color.WHITE else Color.BLACK, 0.07f * a)
        canvas.drawRoundRect(at.left + 8, y - rowH / 2 + 1, at.right - 8, y + rowH / 2 - 1, 16f, 16f, plain)
      }
      sign(canvas, deed, card, at.left + 34, y, colour)
      text.textAlign = Paint.Align.LEFT
      text.textSize = 16f * letters
      text.color = colour
      canvas.drawText(label, at.left + 62, y + text.textSize * 0.35f, text)
    }
    plain.color = ink(if (night) Color.WHITE else Color.BLACK, 0.12f * a)
    canvas.drawRect(at.left + 20, at.top + 8 + 2 * rowH + 4, at.right - 20, at.top + 8 + 2 * rowH + 4.7f, plain)
    canvas.restore()
  }

  /** The signs of the phone's own menu, thin lines in a square of 24. */
  private fun sign(canvas: Canvas, deed: Deed, card: Card, x: Float, y: Float, colour: Int) {
    stroke.color = colour
    stroke.strokeWidth = 1.7f
    plain.color = colour
    canvas.save()
    canvas.translate(x - 12, y - 12)
    path.rewind()
    when (deed) {
      Deed.FLOAT -> {
        path.moveTo(11.5f, 3.6f); path.lineTo(6.4f, 3.6f); path.arcTo(2.9f, 3.6f, 9.9f, 10.6f, 270f, -90f, false)
        path.lineTo(2.9f, 17.6f); path.arcTo(2.9f, 14.1f, 9.9f, 21.1f, 180f, -90f, false)
        path.lineTo(17.4f, 21.1f); path.arcTo(13.9f, 14.1f, 20.9f, 21.1f, 90f, -90f, false); path.lineTo(20.9f, 15.4f)
        canvas.drawPath(path, stroke)
        canvas.drawRoundRect(14.8f, 2.9f, 21.1f, 12.2f, 1.9f, 1.9f, stroke)
      }
      Deed.SPLIT -> {
        canvas.drawRoundRect(2.9f, 2.9f, 21.1f, 21.1f, 4f, 4f, stroke)
        canvas.drawLine(2.9f, 12f, 21.1f, 12f, stroke)
      }
      Deed.LOCK -> {
        canvas.drawRoundRect(3.4f, 9.8f, 20.6f, 20.9f, 3f, 3f, stroke)
        val o = if (card.app.locked) 1.6f else 0f
        path.moveTo(7.7f, 9.8f); path.lineTo(7.7f, 7.2f - o); path.arcTo(7.7f, 2.9f - o, 16.3f, 11.5f - o, 180f, 180f, false)
        if (!card.app.locked) path.lineTo(16.3f, 9.8f)
        canvas.drawPath(path, stroke)
        canvas.drawCircle(12f, 14.2f, 1.3f, plain)
        canvas.drawLine(12f, 14.6f, 12f, 17.2f, stroke)
      }
      Deed.HIDE -> {
        path.moveTo(1.6f, 12f); path.quadTo(6.4f, 5.6f, 12f, 5.6f); path.quadTo(17.6f, 5.6f, 22.4f, 12f); path.quadTo(17.6f, 18.4f, 12f, 18.4f); path.quadTo(6.4f, 18.4f, 1.6f, 12f); path.close()
        canvas.drawPath(path, stroke)
        canvas.drawCircle(12f, 12f, 3.2f, stroke)
        if (!card.app.hidden) canvas.drawLine(4f, 3.4f, 20f, 20.6f, stroke)
      }
      Deed.INFO -> {
        canvas.drawCircle(12f, 12f, 9.2f, stroke)
        canvas.drawCircle(12f, 7.7f, 1.15f, plain)
        canvas.drawLine(12f, 11.2f, 12f, 16.6f, stroke)
      }
      Deed.MANAGE -> {
        canvas.drawRoundRect(3f, 3f, 21f, 21f, 2.6f, 2.6f, stroke)
        for (k in 0..1) {
          canvas.drawCircle(7.7f, 9.4f + k * 5.4f, 1.3f, plain)
          canvas.drawLine(11.4f, 9.4f + k * 5.4f, 16.8f, 9.4f + k * 5.4f, stroke)
        }
      }
    }
    canvas.restore()
  }

  // ---- For screen readers: the same, as things to press ----

  /** Its place, its words and what a press does. */
  private class Thing(val at: RectF, val words: String, val out: (() -> Unit)?, val press: () -> Unit)

  private fun things(): List<Thing> {
    if (leaving || !loaded) return emptyList()
    menu?.takeIf { menuOpen.goal > 0f }?.let { card ->
      val at = menuAt(card)
      return choices(card).mapIndexed { i, (deed, label) -> Thing(RectF(at.left, at.top + rowTop(i), at.right, at.top + rowTop(i) + rowH), label, null) { choose(card, deed) } }
    }
    val r = mutableListOf<Thing>()
    for (c in here) {
      val (x, off) = placeOf(c)
      if (off > 1.4f) continue
      val left = max(0f, x - cardW / 2)
      val right = min(wide, x + cardW / 2)
      r += Thing(RectF(left, top, right, top + cardH), "Open ${c.app.label}${if (c.app.locked) ", locked" else ""}", { if (!c.app.locked) close(listOf(c), -1300f) }) { if (picking != null) owner.paired(picking!!.app, c.app) else owner.open(c.app) }
      if (off < 0.4f && picking == null) r += Thing(RectF(right - 48, top - 54, right, top - 6), "Options for ${c.app.label}", null) { show(c) }
    }
    if (picking == null && here.any { !it.app.locked }) r += Thing(RectF(wide / 2 - 72, pillY - 24, wide / 2 + 72, pillY + 24), "Close all", null) { closeAll() }
    r += Thing(RectF(0f, tall - 44, wide, tall), "Back to home screen", null) { backOut() }
    return r
  }

  private val nodes = object : AccessibilityNodeProvider() {
    override fun createAccessibilityNodeInfo(id: Int): AccessibilityNodeInfo? {
      val spot = IntArray(2).also(::getLocationOnScreen)
      if (id == HOST_VIEW_ID) {
        @Suppress("DEPRECATION") val node = AccessibilityNodeInfo.obtain(this@RecentsView)
        onInitializeAccessibilityNodeInfo(node)
        node.contentDescription = "Recent apps"
        things().indices.forEach { node.addChild(this@RecentsView, it + 1) }
        return node
      }
      val thing = things().getOrNull(id - 1) ?: return null
      @Suppress("DEPRECATION") val node = AccessibilityNodeInfo.obtain(this@RecentsView, id)
      node.packageName = context.packageName
      node.className = "android.widget.Button"
      node.contentDescription = thing.words
      node.setParent(this@RecentsView)
      val at = Rect((thing.at.left * d).toInt(), (thing.at.top * d).toInt(), (thing.at.right * d).toInt(), (thing.at.bottom * d).toInt())
      @Suppress("DEPRECATION") node.setBoundsInParent(at)
      node.setBoundsInScreen(Rect(at).apply { offset(spot[0], spot[1]) })
      node.isVisibleToUser = true
      node.isEnabled = true
      node.isClickable = true
      node.isFocusable = true
      node.isAccessibilityFocused = focus == id
      node.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_CLICK)
      node.addAction(if (focus == id) AccessibilityNodeInfo.AccessibilityAction.ACTION_CLEAR_ACCESSIBILITY_FOCUS else AccessibilityNodeInfo.AccessibilityAction.ACTION_ACCESSIBILITY_FOCUS)
      if (thing.out != null) node.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_DISMISS)
      return node
    }

    private var focus = 0

    override fun performAction(id: Int, action: Int, arguments: Bundle?): Boolean {
      if (id == HOST_VIEW_ID) return performAccessibilityAction(action, arguments)
      val thing = things().getOrNull(id - 1) ?: return false
      when (action) {
        AccessibilityNodeInfo.ACTION_CLICK -> thing.press()
        AccessibilityNodeInfo.ACTION_DISMISS -> thing.out?.invoke() ?: return false
        AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS -> { focus = id; tell(id, AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED) }
        AccessibilityNodeInfo.ACTION_CLEAR_ACCESSIBILITY_FOCUS -> { focus = 0; tell(id, AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUS_CLEARED) }
        else -> return false
      }
      return true
    }
  }

  private fun tell(id: Int, kind: Int) {
    @Suppress("DEPRECATION") val event = AccessibilityEvent.obtain(kind)
    event.packageName = context.packageName
    event.className = "android.widget.Button"
    event.contentDescription = things().getOrNull(id - 1)?.words
    event.setSource(this, id)
    parent?.requestSendAccessibilityEvent(this, event)
  }

  private var over = 0
  override fun dispatchHoverEvent(e: MotionEvent): Boolean {
    val at = if (e.actionMasked == MotionEvent.ACTION_HOVER_EXIT) 0 else things().indexOfFirst { it.at.contains(e.x / d, e.y / d) } + 1
    if (at != over) {
      over = at
      if (at > 0) tell(at, AccessibilityEvent.TYPE_VIEW_HOVER_ENTER)
    }
    return true
  }

  override fun getAccessibilityNodeProvider(): AccessibilityNodeProvider = nodes

  companion object {
    /** A card's part of the screen, as on the phone's own list. */
    const val PART = 0.68f
    private const val PART_LYING = 0.6f
    private const val GAP = 18f
    private const val ROUND = 28f
    /** How much smaller those beside the middle one are. */
    private const val SMALLER = 0.08f
    /** How far below their place they start. */
    private const val RISE = 96f
    private const val SLOP = 7f
    private const val HOLD_MS = 420L
    /** So long a tap waits for the cards. */
    private const val SOON_MS = 8000L
    /** This part of its height up, and it is closed. */
    private const val FAR = 0.17f
    /** This far down, and it is locked. */
    private const val LOCK_AT = 52f
  }
}
