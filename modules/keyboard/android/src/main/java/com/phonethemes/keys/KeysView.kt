package com.phonethemes.keys

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextPaint
import android.text.TextUtils
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * The keys, the words over them and all that a finger can do there: a tap, holding a letter for its accents, sliding from
 * letter to letter, holding the space bar to move the cursor. It only tells [Told] of it.
 */
@SuppressLint("ViewConstructor")
class KeysView(context: Context, private val told: Told) : View(context) {
  interface Told {
    fun down(key: Key)
    fun key(id: String)
    /** Held on: [round] counts up. */
    fun again(id: String, round: Int)
    fun drawn(x: FloatArray, y: FloatArray, n: Int)
    fun offer(at: Int)
    fun cursor(steps: Int, lines: Int)
    fun cursorEnds()
    /** The comma key, held. */
    fun smile()
    /** The key to the numbers or back, held. */
    fun menu()
    fun mic()
    /** All of the screenshots and recordings. */
    fun pictures()
    fun shot(shot: Shot)
    /** What was copied last. */
    fun clip()
    /** What the short word stands for. */
    fun short()
    fun bothHands()
    val language: String
  }

  var looks = Looks(false)
    set(value) { field = value; invalidate() }
  var keys: List<Key> = emptyList()
    set(value) { field = value; laid = false; invalidate() }
  /** The words over the keys, and the one of them that space takes. */
  var offers: List<String> = emptyList()
  var fix = -1
  /** The grey words: what a tap on them adds. */
  var phrase: String? = null
  /** In front of the offers while emoji are looked for. */
  var query: String? = null
  /** Slide from letter to letter: only where the page has letters. */
  var slides = true
  var bubbles = true
  /** -1: for the left hand; 1: for the right one. */
  var hand = 0
    set(value) { field = value; laid = false; requestLayout(); invalidate() }
  /** How large the keys are. */
  var size = 1f
    set(value) { field = value; laid = false; requestLayout(); invalidate() }
  /** The newest screenshots and recordings, in place of the words; and how each of them looks. */
  var shots: List<Shot> = emptyList()
  var small: (Shot) -> Bitmap? = { null }
  /** What was copied last, in place of the words. */
  var clip: String? = null
  /** What the short word at the cursor stands for: over the keys, alone. */
  var short: String? = null
  /** Their sign beside the microphone. */
  var pictures = false
    set(value) { field = value; invalidate() }

  private val dp = resources.displayMetrics.density
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val words = Looks.paint(Looks.words())
  private val strong = Looks.paint(Looks.words(600))
  private val signs = Looks.paint(Looks.signs(context))
  private val main = Handler(Looper.getMainLooper())
  private val box = RectF()
  private val path = Path()

  /** The keys' places in px. */
  private class Placed(val key: Key, val at: RectF)
  private var placed: List<Placed> = emptyList()
  private var laid = false
  private val kx get() = if (hand == 0) 1f else 0.8f
  private val left get() = if (hand > 0) width * 0.2f else 0f
  private fun ky() = dp * size

  fun wideDp(): Float = max(200f, width / dp)

  override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(MeasureSpec.getSize(w), (Layouts.WHOLE * ky()).toInt())
  override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) { laid = false; onWide?.invoke() }
  var onWide: (() -> Unit)? = null

  private fun lay() {
    if (laid) return
    laid = true
    placed = keys.map { k -> Placed(k, RectF(left + k.x * dp * kx, k.y * ky(), left + (k.x + k.w) * dp * kx, (k.y + k.h) * ky())) }
  }

  /** Middle of each letter's key, for the words that are drawn. */
  fun middles(): Map<Char, FloatArray> { lay(); return placed.filter { it.key.id.length == 1 && it.key.id[0].isLetter() }.associate { it.key.id[0].lowercaseChar() to floatArrayOf(it.at.centerX(), it.at.centerY()) } }
  fun keyWidth(): Float { lay(); return placed.firstOrNull { it.key.kind == Key.LETTER }?.at?.width()?.plus(6 * dp * kx) ?: 1f }

  // Drawing

  private fun text(canvas: Canvas, t: String, paint: Paint, x: Float, y: Float, sizeDp: Float, colour: Int, most: Float = Float.MAX_VALUE) {
    paint.textSize = sizeDp * dp
    paint.color = colour
    val w = paint.measureText(t)
    if (w > most) paint.textSize = paint.textSize * most / w
    canvas.drawText(t, x, y - (paint.ascent() + paint.descent()) / 2, paint)
  }

  override fun onDraw(canvas: Canvas) {
    lay()
    val s = min(1.15f, size)
    drawOffers(canvas)
    val moving = track
    for (p in placed) {
      val k = p.key
      val on = p === pressed && !sliding && more == null && !(bubbles && k.kind == Key.LETTER && k.id.length <= 2) && !moving
      fill.color = when { on && k.kind == Key.GO -> 0xFF0869D8.toInt(); on -> looks.pressed; k.kind == Key.GO -> looks.blue; k.kind == Key.LIT -> looks.lit; k.kind == Key.OTHER -> looks.other; else -> looks.key }
      box.set(p.at)
      if (on) box.inset(1 * dp, 1 * dp)
      canvas.drawRoundRect(box, 9.5f * dp, 9.5f * dp, fill)
      if (moving) continue
      val ink = when (k.kind) { Key.GO -> 0xFFFFFFFF.toInt(); Key.LIT -> 0xFF000000.toInt(); Key.SPACE -> looks.dim; else -> looks.ink }
      val big = when { k.sign -> 22f; k.kind == Key.SPACE -> 15f; k.kind == Key.GO || k.id.length > 1 && k.id != k.face || k.face.length > 2 -> 16f; else -> if (k.h > 45) 26f else 23f }
      if (k.id == "shift") { arrow(canvas, p.at.centerX(), p.at.centerY(), s, ink, keys.first { it.id == "shift" }.let { it.kind == Key.LIT }); continue }
      text(canvas, k.face, if (k.sign) signs else words, p.at.centerX(), p.at.centerY() + if (k.smile) 6 * s * dp else 0f, big * s, ink, p.at.width() - 3 * dp)
      if (k.smile) text(canvas, Looks.sign(Looks.SMILE), signs, p.at.centerX(), p.at.top + 12.5f * s * dp, 15f * s, looks.dim)
      if (k.digit.isNotEmpty()) text(canvas, k.digit, words, p.at.right - 7 * dp, p.at.top + 8.5f * s * dp, 10f * s, looks.dim)
    }
    if (hand != 0) text(canvas, Looks.sign(if (hand > 0) Looks.LEFT else Looks.RIGHT), signs, if (hand > 0) width * 0.1f else width * 0.9f, height * 0.45f, 28f, looks.dim)
    if (sliding || trail.isNotEmpty()) drawTrail(canvas)
    val p = pressed
    if (p != null && bubbles && p.key.kind == Key.LETTER && p.key.id.length <= 2 && !sliding && more == null && !moving) bubble(canvas, p)
    more?.let { drawMore(canvas, it) }
  }

  /** All letters large, until shift is tapped again: the arrow stands on a line. */
  var locked = false

  private fun arrow(canvas: Canvas, x: Float, y: Float, s: Float, ink: Int, full: Boolean) {
    val u = dp * s
    val up = if (locked) y - 2 * u else y
    path.rewind()
    path.moveTo(x, up - 9.5f * u)
    path.lineTo(x + 9.5f * u, up + 0.6f * u)
    path.lineTo(x + 4.6f * u, up + 0.6f * u)
    path.lineTo(x + 4.6f * u, up + 8 * u)
    path.lineTo(x - 4.6f * u, up + 8 * u)
    path.lineTo(x - 4.6f * u, up + 0.6f * u)
    path.lineTo(x - 9.5f * u, up + 0.6f * u)
    path.close()
    fill.color = ink
    fill.style = if (full) Paint.Style.FILL_AND_STROKE else Paint.Style.STROKE
    fill.strokeWidth = (if (full) 1.4f else 1.7f) * u
    fill.strokeJoin = Paint.Join.ROUND
    canvas.drawPath(path, fill)
    fill.style = Paint.Style.FILL
    if (locked) canvas.drawRoundRect(x - 5.4f * u, up + 10.6f * u, x + 5.4f * u, up + 12.8f * u, u, u, fill)
  }

  private val grey = "\u2026"
  private fun drawOffers(canvas: Canvas) {
    offerAt.clear()
    if (keys.firstOrNull()?.y ?: 50f < 40f) return
    val y = 25 * ky()
    var x0 = left + 10 * dp
    var x1 = left + width * kx - 10 * dp
    if (query == null) {
      fun end(sign: Int, code: Int, size: Float) {
        offerAt += RectF(x1 - 36 * dp, 4 * ky(), x1 + 4 * dp, 46 * ky()) to code
        press(canvas)
        text(canvas, Looks.sign(sign), signs, x1 - 16 * dp, y, size, looks.ink)
        x1 -= 40 * dp
      }
      end(Looks.MIC, MIC, 24f)
      if (pictures) end(Looks.PICTURES, PICTURES, 23f)
      short?.let { return pill(canvas, Looks.WORDS, it, x0, x1, y, SHORT) }
      clip?.let { pill(canvas, Looks.COPIED, it, x0, if (shots.isEmpty()) x1 else x0 + (x1 - x0) * 0.5f, y, CLIP) }
      if (shots.isNotEmpty()) return drawShots(canvas, if (clip == null) x0 else x0 + (x1 - x0) * 0.5f + 8 * dp, x1)
      if (clip != null) return
    }
    query?.let {
      signs.textAlign = Paint.Align.CENTER
      text(canvas, Looks.sign(Looks.SEARCH), signs, x0 + 14 * dp, y, 18f, looks.dim)
      words.textAlign = Paint.Align.LEFT
      text(canvas, it.ifEmpty { "Search Emoji" }, words, x0 + 28 * dp, y, 16f, if (it.isEmpty()) looks.dim else looks.ink, 110 * dp)
      words.textAlign = Paint.Align.CENTER
      x0 += (if (it.isEmpty()) 150 else 28 + 20 + words.measureText(it).div(dp).toInt()) * dp
    }
    val said = phrase
    if (said != null && query == null) {
      // One long place for the whole sentence, and the best word beside it.
      val one = offers.firstOrNull { !it.equals(said.trim().substringBefore(' '), true) }
      val cut = if (one != null) x0 + (x1 - x0) * 0.68f else x1
      offerAt += RectF(x0, 4 * ky(), cut, 46 * ky()) to PHRASE
      press(canvas)
      text(canvas, grey + said.trimEnd(), words, (x0 + cut) / 2, y, 17f, looks.dim, cut - x0 - 16 * dp)
      if (one != null) {
        offerAt += RectF(cut, 4 * ky(), x1, 46 * ky()) to offers.indexOf(one)
        press(canvas)
        divide(canvas, cut)
        text(canvas, one, words, (cut + x1) / 2, y, 17f, looks.ink, x1 - cut - 10 * dp)
      }
      return
    }
    if (offers.isEmpty()) return
    if (offers.size == 1 && offers[0].length > 3 && offers[0].all { it.isDigit() } && query == null) {
      offerAt += RectF(x0, 4 * ky(), x1, 46 * ky()) to 0
      press(canvas)
      text(canvas, "From Messages  ${offers[0]}", strong, (x0 + x1) / 2, y, 17f, looks.ink)
      return
    }
    val w = (x1 - x0) / max(if (query == null) 3 else 1, offers.size)
    for ((i, t) in offers.withIndex()) {
      val at = RectF(x0 + i * w, 4 * ky(), x0 + (i + 1) * w, 46 * ky())
      offerAt += at to i
      if (i == fix) {
        fill.color = looks.key
        box.set(at.left + 2 * dp, y - 17 * dp, at.right - 2 * dp, y + 17 * dp)
        canvas.drawRoundRect(box, 12 * dp, 12 * dp, fill)
      } else if (i > 0 && i - 1 != fix && query == null) divide(canvas, at.left)
      press(canvas)
      text(canvas, if (fix >= 0 && i == 0) "\u201C$t\u201D" else t, words, at.centerX(), y, if (query == null) 17f else 27f, looks.ink, w - 10 * dp)
    }
  }

  private fun divide(canvas: Canvas, x: Float) {
    fill.color = looks.line
    canvas.drawRect(x - dp / 2, 25 * ky() - 10 * dp, x + dp / 2, 25 * ky() + 10 * dp, fill)
  }

  /** One long place with a sign before it: something that is written at a tap. */
  private fun pill(canvas: Canvas, sign: Int, said: String, x0: Float, x1: Float, y: Float, code: Int) {
    offerAt += RectF(x0 - 4 * dp, 0f, x1, 48 * ky()) to code
    fill.color = if (offerAt.lastIndex == offerDown) looks.other else looks.key
    box.set(x0, y - 18 * dp, x1, y + 18 * dp)
    canvas.drawRoundRect(box, 13 * dp, 13 * dp, fill)
    text(canvas, Looks.sign(sign), signs, x0 + 19 * dp, y, 18f, looks.blue)
    line.color = looks.ink
    line.textSize = 16f * dp
    val shown = TextUtils.ellipsize(said.take(200).replace('\n', ' '), line, x1 - x0 - 46 * dp, TextUtils.TruncateAt.END).toString()
    canvas.drawText(shown, x0 + 34 * dp, y - (line.ascent() + line.descent()) / 2, line)
  }
  private val line = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Looks.words() }

  /** As many as there is room for, each no higher than the words' row. */
  private fun drawShots(canvas: Canvas, x0: Float, x1: Float) {
    var x = x0
    val top = 5 * ky()
    val high = 40 * ky()
    for ((i, s) in shots.withIndex()) {
      val wide = high * if (s.film) 1.15f else 0.8f
      if (x + wide > x1) break
      box.set(x, top, x + wide, top + high)
      offerAt += RectF(x - 4 * dp, 0f, x + wide + 4 * dp, 48 * ky()) to SHOT - i
      if (offerAt.lastIndex == offerDown) box.inset(2 * dp, 2 * dp)
      fill.color = looks.other
      canvas.drawRoundRect(box, 9 * dp, 9 * dp, fill)
      small(s)?.let { b ->
        val by = max(box.width() / b.width, box.height() / b.height)
        val w = box.width() / by
        val h = box.height() / by
        cut.set(((b.width - w) / 2).toInt(), ((b.height - h) / 2).toInt(), ((b.width + w) / 2).toInt(), ((b.height + h) / 2).toInt())
        path.rewind()
        path.addRoundRect(box, 9 * dp, 9 * dp, Path.Direction.CW)
        canvas.save()
        canvas.clipPath(path)
        canvas.drawBitmap(b, cut, box, film)
        canvas.restore()
      }
      fill.color = 0xFFFFFFFF.toInt()
      fill.style = Paint.Style.STROKE
      fill.strokeWidth = 1.5f * dp
      canvas.drawRoundRect(box, 9 * dp, 9 * dp, fill)
      fill.style = Paint.Style.FILL
      if (s.film) {
        val said = "▶ ${ShotsView.long(s.long)}"
        strong.textSize = 9.5f * dp
        val w = min(strong.measureText(said) + 8 * dp, wide - 6 * dp)
        fill.color = 0x99000000.toInt()
        canvas.drawRoundRect(x + 3 * dp, top + high - 17 * dp, x + 3 * dp + w, top + high - 3 * dp, 6 * dp, 6 * dp, fill)
        text(canvas, said, strong, x + 3 * dp + w / 2, top + high - 10 * dp, 9.5f, 0xFFFFFFFF.toInt(), w - 6 * dp)
      }
      x += wide + 8 * dp
    }
  }
  private val cut = Rect()
  private val film = Paint(Paint.FILTER_BITMAP_FLAG)

  /** The one that was just given its place in [offerAt], while a finger is on it. */
  private fun press(canvas: Canvas) {
    val i = offerAt.lastIndex
    if (i != offerDown) return
    fill.color = looks.other
    box.set(offerAt[i].first)
    box.inset(2 * dp, 4 * dp)
    canvas.drawRoundRect(box, 12 * dp, 12 * dp, fill)
  }
  private val offerAt = ArrayList<Pair<RectF, Int>>()
  private var offerDown = -1

  /** The letter, large, over the finger. */
  private fun bubble(canvas: Canvas, p: Placed) {
    val r = p.at
    val high = min(56 * dp, r.top)
    val top = r.top - high
    val half = r.width() / 2 + 12 * dp
    val cx = r.centerX().coerceIn(half + 2 * dp, width - half - 2 * dp)
    val l = cx - half
    val e = cx + half
    val b = 14 * dp
    path.rewind()
    path.moveTo(l + b, top)
    path.lineTo(e - b, top)
    path.quadTo(e, top, e, top + b)
    val neck = top + high * 0.68f
    path.lineTo(e, neck)
    path.cubicTo(e, neck + 14 * dp, r.right, neck + 14 * dp, r.right, r.top + 10 * dp)
    path.lineTo(r.right, r.bottom - 9 * dp)
    path.quadTo(r.right, r.bottom, r.right - 9 * dp, r.bottom)
    path.lineTo(r.left + 9 * dp, r.bottom)
    path.quadTo(r.left, r.bottom, r.left, r.bottom - 9 * dp)
    path.lineTo(r.left, r.top + 10 * dp)
    path.cubicTo(r.left, neck + 14 * dp, l, neck + 14 * dp, l, neck)
    path.lineTo(l, top + b)
    path.quadTo(l, top, l + b, top)
    path.close()
    fill.color = looks.pop
    fill.setShadowLayer(7 * dp, 0f, 3 * dp, 0x38000000)
    canvas.drawPath(path, fill)
    fill.clearShadowLayer()
    text(canvas, p.key.face, words, cx, top + high * 0.45f, 34f, looks.ink, half * 2 - 8 * dp)
  }

  // A held letter

  private class More(val list: List<String>, val at: RectF, val each: Float, var on: Int)
  private var more: More? = null

  private fun openMore(p: Placed): Boolean {
    val digit = p.key.digit
    val own = Layouts.more(p.key.id, told.language)
    // With a sign on it: the others of its kind, then the letter's accents. With a number, or nothing: the letter and its accents.
    val signs = Layouts.SIGNS[p.key.id.lowercase()]?.takeIf { it.first() == digit }
    val list = (if (signs != null) signs.drop(1) + own.drop(1) + digit else own.ifEmpty { if (digit.isEmpty()) emptyList() else listOf(p.key.id) } + digit).filter(String::isNotEmpty).toMutableList()
    if (list.size < 2 && signs == null) return false
    val each = min(38 * dp, (width - 24 * dp) / list.size)
    val w = list.size * each + 12 * dp
    val x = (p.at.centerX() - each / 2 - 6 * dp).coerceIn(6 * dp, width - 6 * dp - w)
    val y = max(1f, p.at.top - 58 * dp)
    more = More(list, RectF(x, y, x + w, y + 56 * dp), each, 0)
    more!!.on = near(more!!, fingerX)
    // The number, or the sign itself, stands under the finger, wherever there was room: held and let go, that is what is written.
    list.add(more!!.on, list.removeAt(if (digit.isNotEmpty()) list.size - 1 else 0))
    return true
  }

  private fun near(m: More, x: Float) = ((x - m.at.left - 6 * dp) / m.each).toInt().coerceIn(0, m.list.size - 1)

  private fun drawMore(canvas: Canvas, m: More) {
    fill.color = looks.pop
    fill.setShadowLayer(9 * dp, 0f, 4 * dp, 0x38000000)
    canvas.drawRoundRect(m.at, 17 * dp, 17 * dp, fill)
    fill.clearShadowLayer()
    m.list.forEachIndexed { i, c ->
      val x = m.at.left + 6 * dp + m.each * (i + 0.5f)
      if (i == m.on) {
        fill.color = looks.blue
        box.set(x - m.each / 2 + dp, m.at.top + 6 * dp, x + m.each / 2 - dp, m.at.bottom - 6 * dp)
        canvas.drawRoundRect(box, 12 * dp, 12 * dp, fill)
      }
      text(canvas, if (c.length == 1 && Layouts.isMark(c[0])) "◌$c" else c, words, x, m.at.centerY(), 24f, if (i == m.on) 0xFFFFFFFF.toInt() else looks.ink, m.each - 4 * dp)
    }
  }

  // The finger

  private var pointer = -1
  private var pressed: Placed? = null
  private var fingerX = 0f
  private var fingerY = 0f
  private var downX = 0f
  private var downY = 0f
  private var downAt = 0L
  private var sliding = false
  private var track = false
  private var acted = false
  private var special = NONE
  private var way = FloatArray(1024)
  private var steps = 0
  private val trail = ArrayDeque<Triple<Float, Float, Long>>()

  private val held = Runnable { hold() }
  private var round = 0
  private val repeat = object : Runnable {
    override fun run() {
      if (pressed?.key?.id != "del") return
      acted = true
      told.again("del", ++round)
      main.postDelayed(this, if (round < 18) 62L else 130L)
    }
  }

  private fun keyAt(x: Float, y: Float): Placed? {
    lay()
    var best: Placed? = null
    var least = Float.MAX_VALUE
    for (p in placed) {
      val dx = max(0f, max(p.at.left - x, x - p.at.right))
      // The rows count more: a finger beside a letter means its own row.
      val dy = max(0f, max(p.at.top - y, y - p.at.bottom)) * 1.4f
      val d = dx * dx + dy * dy
      if (d < least) { least = d; best = p }
    }
    return if (least < (30 * dp) * (30 * dp)) best else null
  }

  private fun begin(id: Int, x: Float, y: Float) {
    pointer = id
    downX = x; downY = y; fingerX = x; fingerY = y
    downAt = SystemClock.uptimeMillis()
    acted = false
    sliding = false
    track = false
    round = 0
    special = NONE
    pressed = null
    val top = placed.minOfOrNull { it.at.top } ?: 0f
    if (hand != 0 && (if (hand > 0) x < width * 0.2f else x > width * 0.8f)) special = HAND
    else if (y < top - 3 * dp && offerAt.isNotEmpty()) {
      special = OFFER
      offerDown = offerAt.indexOfFirst { it.first.left <= x && x < it.first.right }
    } else pressed = keyAt(x, y)
    pressed?.let {
      told.down(it.key)
      if (it.key.id == "del") { acted = true; told.key("del"); main.postDelayed(repeat, 420) } else main.postDelayed(held, if (it.key.kind == Key.SPACE) 300 else 330)
      way[0] = x; way[1] = y; steps = 1
    }
    invalidate()
  }

  private fun hold() {
    if (sliding) return
    val p = pressed ?: return
    if (p.key.smile || p.key.id == "123" || p.key.id == "abc") {
      // Done: the finger that is still there does no more.
      pressed = null
      if (p.key.smile) told.smile() else told.menu()
      invalidate()
      return
    }
    if (p.key.kind == Key.SPACE) {
      track = true
      acted = true
      gone = 0; goneDown = 0
      downX = fingerX; downY = fingerY
      told.down(p.key)
    } else if (p.key.kind == Key.LETTER && openMore(p)) acted = true
    invalidate()
  }

  private var gone = 0
  private var goneDown = 0

  private fun move(x: Float, y: Float) {
    fingerX = x; fingerY = y
    if (track) {
      val now = ((x - downX) / (9 * dp)).toInt()
      val down = ((y - downY) / (26 * dp)).toInt()
      if (now != gone || down != goneDown) { told.cursor(now - gone, down - goneDown); gone = now; goneDown = down }
      return
    }
    more?.let { m -> near(m, x).let { if (it != m.on) { m.on = it; invalidate() } }; return }
    if (special == OFFER) { if (offerDown >= 0 && !offerAt[offerDown].first.let { x > it.left - 10 * dp && x < it.right + 10 * dp && y < it.bottom + 24 * dp }) { offerDown = -1; invalidate() }; return }
    if (special != NONE) return
    val p = pressed ?: return
    if (p.key.id == "del") { if (hypot(x - downX, y - downY) > 60 * dp) main.removeCallbacks(repeat); return }
    if (sliding) { trail.addLast(Triple(x, y, SystemClock.uptimeMillis())); invalidate(); return }
    val far = hypot(x - downX, y - downY)
    if (slides && p.key.kind == Key.LETTER && p.key.id.length == 1 && p.key.id[0].isLetter() && far > max(26 * dp, p.at.width() * 0.95f)) {
      sliding = true
      main.removeCallbacks(held)
      trail.addLast(Triple(x, y, SystemClock.uptimeMillis()))
      invalidate()
      return
    }
    // The key goes along with a finger that was a little off.
    if (!slides || p.key.kind != Key.LETTER) {
      val now = keyAt(x, y)
      if (now != null && now !== p && now.key.id != "del") {
        pressed = now
        main.removeCallbacks(held)
        if (now.key.kind == Key.LETTER) main.postDelayed(held, 420)
        invalidate()
      }
    }
  }

  private fun note(x: Float, y: Float) {
    if (steps * 2 + 2 > way.size) return
    way[steps * 2] = x; way[steps * 2 + 1] = y; steps++
  }

  private fun end(cancel: Boolean = false) {
    main.removeCallbacks(held)
    main.removeCallbacks(repeat)
    val p = pressed
    val m = more
    val was = special
    pressed = null
    more = null
    pointer = -1
    special = NONE
    val offer = offerDown
    offerDown = -1
    invalidate()
    if (cancel) { if (track) told.cursorEnds(); track = false; sliding = false; trail.clear(); return }
    when {
      was == OFFER -> if (offer >= 0 && offer < offerAt.size) reach(offerAt[offer].second)
      was == HAND -> told.bothHands()
      track -> { track = false; told.cursorEnds() }
      m != null -> told.key(m.list[m.on])
      sliding -> {
        sliding = false
        val n = steps
        told.drawn(FloatArray(n) { way[it * 2] }, FloatArray(n) { way[it * 2 + 1] }, n)
      }
      p != null && !(acted && p.key.id == "del") -> told.key(p.key.id)
    }
  }

  private fun reach(code: Int) = when {
    code == MIC -> told.mic()
    code == PICTURES -> told.pictures()
    code == CLIP -> told.clip()
    code == SHORT -> told.short()
    code <= SHOT -> shots.getOrNull(SHOT - code)?.let(told::shot) ?: Unit
    else -> told.offer(code)
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(e: MotionEvent): Boolean {
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
        // The next letter before the last finger was up: that one counts first.
        if (pointer >= 0) { if (sliding || track || more != null) return true; end() }
        e.actionIndex.let { begin(e.getPointerId(it), e.getX(it), e.getY(it)) }
      }
      MotionEvent.ACTION_MOVE -> {
        val i = e.findPointerIndex(pointer)
        if (i >= 0) {
          if (pressed != null) { for (h in 0 until e.historySize) note(e.getHistoricalX(i, h), e.getHistoricalY(i, h)); note(e.getX(i), e.getY(i)) }
          move(e.getX(i), e.getY(i))
        }
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> if (e.getPointerId(e.actionIndex) == pointer) { fingerX = e.getX(e.actionIndex); end() }
      MotionEvent.ACTION_CANCEL -> end(cancel = true)
    }
    return true
  }

  fun stop() { if (pointer >= 0) end(cancel = true) }

  private fun drawTrail(canvas: Canvas) {
    val now = SystemClock.uptimeMillis()
    while (trail.isNotEmpty() && now - trail.first().third > FADES_MS) trail.removeFirst()
    fill.strokeCap = Paint.Cap.ROUND
    for (i in 1 until trail.size) {
      val a = trail[i - 1]
      val b = trail[i]
      val part = 1 - (now - b.third) / FADES_MS.toFloat()
      fill.color = looks.blue
      fill.alpha = (190 * part).toInt().coerceIn(0, 255)
      fill.strokeWidth = (3 + 7 * part) * dp
      canvas.drawLine(a.first, a.second, b.first, b.second, fill)
    }
    fill.alpha = 255
    if (trail.isNotEmpty()) postInvalidateOnAnimation()
  }

  override fun onDetachedFromWindow() { super.onDetachedFromWindow(); stop() }

  companion object {
    const val PHRASE = -2
    private const val FADES_MS = 430L
    private const val NONE = 0
    private const val OFFER = 1
    private const val HAND = 2
    /** What stands over the keys beside the words. */
    private const val MIC = -3
    private const val PICTURES = -4
    private const val CLIP = -5
    private const val SHORT = -6
    /** The first of the screenshots; the next one is one less. */
    private const val SHOT = -10
  }
}
