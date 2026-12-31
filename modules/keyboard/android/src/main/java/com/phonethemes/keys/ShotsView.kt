package com.phonethemes.keys

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Outline
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.text.DateFormat
import java.util.Calendar
import java.util.Date

/** All the newest screenshots and recordings, in place of the keys. A tap sends one. */
@SuppressLint("ViewConstructor", "SetTextI18n")
class ShotsView(context: Context, private val album: Album, private val chosen: (Shot) -> Unit, private val closes: () -> Unit) : LinearLayout(context) {
  var looks = Looks(false)
  var size = 1f
    set(value) { field = value; requestLayout() }
  private val dp = resources.displayMetrics.density
  private fun px(by: Float) = (by * dp).toInt()
  private val list = LinearLayout(context).apply { orientation = VERTICAL; setPadding(0, 0, 0, px(8f)) }
  private val head = TextView(context).apply { text = "Screenshots and recordings"; textSize = 16f; typeface = Looks.words(600); gravity = Gravity.CENTER_VERTICAL }
  private val close = TextView(context).apply { typeface = Looks.signs(context); text = Looks.sign(Looks.CLOSE); textSize = 21f; gravity = Gravity.CENTER; contentDescription = "Back to the keys"; setOnClickListener { closes() } }

  init {
    orientation = VERTICAL
    addView(LinearLayout(context).apply {
      setPadding(px(16f), 0, px(6f), 0)
      addView(head, LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f))
      addView(close, LayoutParams(px(46f), ViewGroup.LayoutParams.MATCH_PARENT))
    }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(44f)))
    addView(ScrollView(context).apply { isVerticalScrollBarEnabled = false; addView(list) }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
  }

  // As tall as the keys, so that nothing moves.
  override fun onMeasure(w: Int, h: Int) = super.onMeasure(w, MeasureSpec.makeMeasureSpec((Layouts.WHOLE * dp * size).toInt(), MeasureSpec.EXACTLY))

  fun show(shots: List<Shot>) {
    head.setTextColor(looks.ink)
    close.setTextColor(looks.ink)
    list.removeAllViews()
    if (shots.isEmpty()) {
      list.addView(TextView(context).apply { text = "No screenshots or recordings yet"; textSize = 16f; setTextColor(looks.dim); gravity = Gravity.CENTER }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(150f)))
      return
    }
    val each = if (resources.displayMetrics.widthPixels / dp >= 600) 7 else 4
    for (row in shots.chunked(each)) {
      val line = LinearLayout(context).apply { setPadding(px(11f), 0, px(11f), px(6f)) }
      for (i in 0 until each) line.addView(row.getOrNull(i)?.let(::cell) ?: View(context), LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
      list.addView(line)
    }
  }

  private fun cell(shot: Shot) = LinearLayout(context).apply {
    orientation = VERTICAL
    setPadding(px(3f), 0, px(3f), 0)
    contentDescription = (if (shot.film) "Recording, " else "Screenshot, ") + since(shot.at)
    setOnClickListener { chosen(shot) }
    val picture = ImageView(context).apply {
      scaleType = ImageView.ScaleType.CENTER_CROP
      setBackgroundColor(looks.other)
    }
    fun fill() { album.small(shot, ::fill)?.let(picture::setImageBitmap) }
    fill()
    addView(FrameLayout(context).apply {
      clipToOutline = true
      outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: Outline) = o.setRoundRect(0, 0, v.width, v.height, 11 * dp) }
      addView(picture, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      if (shot.film) addView(TextView(context).apply {
        text = "▶ ${long(shot.long)}"
        textSize = 10.5f
        typeface = Looks.words(600)
        setTextColor(0xFFFFFFFF.toInt())
        setPadding(px(5f), px(1f), px(5f), px(1f))
        background = GradientDrawable().apply { setColor(0x99000000.toInt()); cornerRadius = 7 * dp }
      }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.START).apply { leftMargin = px(4f); bottomMargin = px(4f) })
    }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(84f)))
    addView(TextView(context).apply { text = since(shot.at); textSize = 11f; maxLines = 1; setTextColor(looks.dim); gravity = Gravity.CENTER; setPadding(0, px(2f), 0, 0) }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
  }

  companion object {
    fun long(ms: Long): String { val s = (ms + 500) / 1000; return if (s >= 3600) "%d:%02d:%02d".format(s / 3600, s / 60 % 60, s % 60) else "%d:%02d".format(s / 60, s % 60) }

    fun since(at: Long, now: Long = System.currentTimeMillis()): String {
      val gone = now - at
      if (gone < 60_000) return "Just now"
      if (gone < 3600_000) return "${gone / 60_000} min ago"
      fun day(t: Long) = Calendar.getInstance().apply { timeInMillis = t }.let { it.get(Calendar.YEAR) * 1000 + it.get(Calendar.DAY_OF_YEAR) }
      return if (day(at) == day(now)) "Today" else if (day(at) == day(now - 24 * 3600_000L)) "Yesterday" else DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date(at)).replace(Regex(",? ?\\b20\\d\\d$"), "")
    }
  }
}
