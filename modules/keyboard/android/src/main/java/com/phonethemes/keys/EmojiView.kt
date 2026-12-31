package com.phonethemes.keys

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.ViewConfiguration
import android.widget.OverScroller
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

class Emoji(val sign: String, val skins: List<String>, val words: String)

/** All emoji by group, as they stand in the assets; only those that this phone can draw. */
class EmojiBook(lines: Sequence<String>) {
  val groups = ArrayList<Pair<String, List<Emoji>>>()

  init {
    val paint = Paint()
    var name = ""
    var list = ArrayList<Emoji>()
    for (line in lines) {
      if (line.startsWith("#") && '\t' !in line) {
        if (list.isNotEmpty()) groups += name to list
        name = line.drop(1)
        list = ArrayList()
        continue
      }
      val part = line.split('\t')
      if (part.size == 3 && paint.hasGlyph(part[0])) list += Emoji(part[0], if (part[1].isEmpty()) emptyList() else part[1].split(' '), part[2])
    }
    if (list.isNotEmpty()) groups += name to list
  }

  /** Those whose names begin with what was typed: the whole name first. */
  fun find(query: String, most: Int = 7): List<String> {
    val asked = query.lowercase().trim().split(' ').filter(String::isNotEmpty)
    if (asked.isEmpty()) return emptyList()
    val out = ArrayList<Pair<Int, String>>()
    for ((_, list) in groups) for (e in list) {
      val words = e.words.split(' ')
      if (!asked.all { a -> words.any { it.startsWith(a) } }) continue
      out += (if (words[0] == asked[0]) 0 else if (words.any { it == asked[0] }) words.indexOf(asked[0]) + 1 else 40) to e.sign
    }
    return out.sortedBy { it.first }.take(most).map { it.second }
  }
}

/** The page of emoji: four rows that are pushed sideways, those used last in front. */
@SuppressLint("ViewConstructor")
class EmojiView(context: Context, private val told: Told) : View(context) {
  interface Told {
    fun emoji(sign: String)
    fun letters()
    fun search()
    fun delete(round: Int, fromEmoji: Boolean)
    /** Used last, the newest first. */
    val used: List<String>
  }

  var looks = Looks(false)
    set(value) { field = value; invalidate() }
  var book: EmojiBook? = null
    set(value) { field = value; fresh() }
  var size = 1f
    set(value) { field = value; requestLayout() }
  var low = true

  private val dp = resources.displayMetrics.density
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val words = Looks.paint(Looks.words())
  private val head = Looks.paint(Looks.words(600)).apply { textAlign = Paint.Align.LEFT }
  private val signs = Looks.paint(Looks.signs(context))
  private val scroller = OverScroller(context)
  private val slop = ViewConfiguration.get(context).scaledTouchSlop
  private val main = Handler(Looper.getMainLooper())
  private val box = RectF()

  private class Part(val name: String, val list: List<Emoji>, var x: Float = 0f, var w: Float = 0f)
  private var parts: List<Part> = emptyList()
  private var at = 0f
  private val cell get() = min(43 * dp * min(1.1f, size), (height - 74 * ky - 58 * dp) / 4)
  private val rows get() = 4
  private val ky get() = dp * size

  override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(MeasureSpec.getSize(w), ((if (low) Layouts.WHOLE else 266f) * ky).toInt())
  override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) = place()

  /** As the page opens: those used last are put in front again. */
  fun fresh() {
    val b = book ?: return
    val used = told.used.map { Emoji(it, emptyList(), "") }
    parts = (if (used.isEmpty()) emptyList() else listOf(Part("Frequently used", used.take(32)))) + b.groups.map { Part(it.first, it.second) }
    at = 0f
    scroller.forceFinished(true)
    place()
  }

  private fun place() {
    var x = 10 * dp
    for (p in parts) {
      p.x = x
      p.w = ceil(p.list.size / rows.toFloat()) * cell
      x += p.w + 14 * dp
    }
    invalidate()
  }

  private val most get() = max(0f, (parts.lastOrNull()?.let { it.x + it.w } ?: 0f) + 10 * dp - width)
  private val now get() = parts.lastOrNull { it.x <= at + 40 * dp } ?: parts.firstOrNull()

  private val top get() = 74 * ky
  private val foot get() = height - 36 * dp

  private fun text(canvas: Canvas, t: String, paint: Paint, x: Float, y: Float, px: Float, colour: Int) {
    paint.textSize = px
    paint.color = colour
    canvas.drawText(t, x, y - (paint.ascent() + paint.descent()) / 2, paint)
  }

  private fun signOf(name: String) = Looks.sign(when (name) { "Frequently used" -> 62942; "Smileys" -> 62306; "People" -> 0xf4a3; "Animals & Nature" -> 62618; "Food & Drink" -> 62192; "Activity" -> 62252; "Travel & Places" -> 61922; "Objects" -> 61889; "Symbols" -> 0xf377; else -> 62225 })

  override fun onDraw(canvas: Canvas) {
    if (scroller.computeScrollOffset()) { at = scroller.currX.toFloat().coerceIn(0f, most); postInvalidateOnAnimation() }
    // Search
    fill.color = looks.other
    box.set(10 * dp, 8 * ky, width - 10 * dp, 44 * ky)
    canvas.drawRoundRect(box, box.height() / 2, box.height() / 2, fill)
    text(canvas, Looks.sign(Looks.SEARCH), signs, 30 * dp, box.centerY(), 18 * dp, looks.dim)
    head.typeface = Looks.words()
    text(canvas, "Search Emoji", head, 44 * dp, box.centerY(), 16 * dp, looks.dim)
    head.typeface = Looks.words(600)
    canvas.save()
    canvas.clipRect(0f, 48 * ky, width.toFloat(), foot - 24 * dp)
    for ((i, p) in parts.withIndex()) {
      if (p.x + p.w < at - 200 * dp || p.x > at + width) continue
      // The heading waits at the edge for as long as its emoji are there.
      val after = parts.getOrNull(i + 1)?.x ?: Float.MAX_VALUE
      val name = p.name.uppercase()
      head.textSize = 13 * dp
      val x = min(max(p.x - at + 4 * dp, 14 * dp), after - at - head.measureText(name) - 10 * dp)
      text(canvas, name, head, x, 60 * ky, 13 * dp, looks.dim)
      val first = max(0, ((at - p.x) / cell).toInt())
      val last = min(((at + width - p.x) / cell).toInt(), (p.list.size - 1) / rows)
      for (c in first..last) for (r in 0 until rows) {
        val e = p.list.getOrNull(c * rows + r) ?: break
        text(canvas, e.sign, words, p.x + (c + 0.5f) * cell - at, top + (r + 0.5f) * cell, cell * 0.7f, looks.ink)
      }
    }
    canvas.restore()
    // The groups
    text(canvas, "ABC", words, 34 * dp, foot, 17 * dp, looks.ink)
    text(canvas, Looks.sign(Looks.BACK), signs, width - 34 * dp, foot, 25 * dp, looks.ink)
    fill.color = looks.other
    box.set(62 * dp, foot - 19 * dp, width - 62 * dp, foot + 19 * dp)
    canvas.drawRoundRect(box, 19 * dp, 19 * dp, fill)
    val w = (box.width() - 12 * dp) / max(1, parts.size)
    for ((i, p) in parts.withIndex()) text(canvas, signOf(p.name), signs, box.left + 6 * dp + w * (i + 0.5f), foot, min(20 * dp, w * 0.8f), if (p === now) looks.blue else looks.dim)
    tones?.let { t ->
      fill.color = looks.pop
      fill.setShadowLayer(9 * dp, 0f, 4 * dp, 0x38000000)
      canvas.drawRoundRect(t.at, 17 * dp, 17 * dp, fill)
      fill.clearShadowLayer()
      t.list.forEachIndexed { i, s ->
        val x = t.at.left + 6 * dp + t.each * (i + 0.5f)
        if (i == t.on) {
          fill.color = looks.blue
          box.set(x - t.each / 2 + dp, t.at.top + 5 * dp, x + t.each / 2 - dp, t.at.bottom - 5 * dp)
          canvas.drawRoundRect(box, 12 * dp, 12 * dp, fill)
        }
        text(canvas, s, words, x, t.at.centerY(), 29 * dp, looks.ink)
      }
    }
  }

  private class Tones(val list: List<String>, val at: RectF, val each: Float, var on: Int)
  private var tones: Tones? = null

  private fun under(x: Float, y: Float): Emoji? {
    val r = ((y - top) / cell).toInt()
    if (y < top || r >= rows) return null
    val p = parts.firstOrNull { x + at >= it.x && x + at < it.x + it.w } ?: return null
    return p.list.getOrNull(((x + at - p.x) / cell).toInt() * rows + r)
  }

  private var downX = 0f
  private var downY = 0f
  private var downAt = 0f
  private var pushes = false
  private var deletes = false
  private var round = 0
  private var speed: VelocityTracker? = null
  private val held = Runnable {
    val here = under(downX, downY) ?: return@Runnable
    // One of those used last knows nothing of its other colours: they are with it in its group.
    val e = if (here.skins.isNotEmpty()) here else book?.groups?.firstNotNullOfOrNull { g -> g.second.firstOrNull { it.skins.isNotEmpty() && (it.sign == here.sign || here.sign in it.skins) } } ?: return@Runnable
    val list = listOf(e.sign) + e.skins
    val each = min(44 * dp, (width - 24 * dp) / list.size)
    val w = each * list.size + 12 * dp
    val x = (downX - w / 2).coerceIn(6 * dp, width - 6 * dp - w)
    val y = max(2f, downY - 92 * dp)
    tones = Tones(list, RectF(x, y, x + w, y + 54 * dp), each, 0)
    performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
    invalidate()
  }
  private val repeat = object : Runnable { override fun run() { told.delete(++round, true); main.postDelayed(this, 62) } }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(e: MotionEvent): Boolean {
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        downX = e.x; downY = e.y; downAt = at
        pushes = !scroller.isFinished
        scroller.forceFinished(true)
        speed = VelocityTracker.obtain()
        deletes = e.y > foot - 24 * dp && e.x > width - 62 * dp
        round = 0
        if (deletes) { told.delete(0, true); main.postDelayed(repeat, 420) } else if (e.y in top..foot - 24 * dp) main.postDelayed(held, 340)
      }
      MotionEvent.ACTION_MOVE -> {
        speed?.addMovement(e)
        val t = tones
        if (t != null) { ((e.x - t.at.left - 6 * dp) / t.each).toInt().coerceIn(0, t.list.size - 1).let { if (it != t.on) { t.on = it; invalidate() } } }
        else if (!deletes && downY < foot - 24 * dp) {
          if (!pushes && abs(e.x - downX) > slop) { pushes = true; main.removeCallbacks(held); downX = e.x }
          if (pushes) { at = (downAt + downX - e.x).coerceIn(0f, most); invalidate() }
        }
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        main.removeCallbacks(held)
        main.removeCallbacks(repeat)
        val t = tones
        tones = null
        val up = e.actionMasked == MotionEvent.ACTION_UP
        if (t != null) { if (up) told.emoji(t.list[t.on]) }
        else if (pushes) {
          speed?.computeCurrentVelocity(1000)
          scroller.fling(at.toInt(), 0, -(speed?.xVelocity ?: 0f).toInt(), 0, 0, most.toInt(), 0, 0)
        } else if (up && !deletes) touched(e.x, e.y)
        speed?.recycle()
        speed = null
        pushes = false
        invalidate()
      }
    }
    return true
  }

  private fun touched(x: Float, y: Float) {
    when {
      y < 46 * ky -> told.search()
      y > foot - 26 * dp && x < 62 * dp -> told.letters()
      y > foot - 26 * dp && x < width - 62 * dp -> {
        val w = (width - 136 * dp) / max(1, parts.size)
        val p = parts.getOrNull(((x - 68 * dp) / w).toInt().coerceIn(0, parts.size - 1)) ?: return
        val to = if (p === parts.first()) 0f else min(most, p.x - 10 * dp)
        scroller.startScroll(at.toInt(), 0, (to - at).toInt(), 0, 320)
      }
      else -> under(x, y)?.let { told.emoji(it.sign) }
    }
  }

  override fun onDetachedFromWindow() { super.onDetachedFromWindow(); main.removeCallbacksAndMessages(null) }
}
