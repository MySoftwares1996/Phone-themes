package com.phonethemes.keys

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Outline
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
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

/** What was copied, and all the newest screenshots and recordings, in place of the keys. A tap writes or sends one. */
@SuppressLint("ViewConstructor", "SetTextI18n")
class ShotsView(context: Context, private val album: Album, private val clips: Clips, private val told: Told) : LinearLayout(context) {
  interface Told {
    fun chosen(shot: Shot)
    fun pasted(clip: Clip)
    /** To the other list. */
    fun turn(copied: Boolean)
    fun closes()
  }

  var looks = Looks(false)
  var size = 1f
    set(value) { field = value; requestLayout() }
  private val dp = resources.displayMetrics.density
  private fun px(by: Float) = (by * dp).toInt()
  private val list = LinearLayout(context).apply { orientation = VERTICAL; setPadding(0, 0, 0, px(8f)) }
  private fun tab(name: String, copied: Boolean) = TextView(context).apply { text = name; textSize = 15f; maxLines = 1; typeface = Looks.words(600); gravity = Gravity.CENTER; setPadding(px(13f), 0, px(13f), 0); setOnClickListener { if (this@ShotsView.copied != copied) told.turn(copied) } }
  private val one = tab("Copied", true)
  private val two = tab("Screenshots", false)
  /** Which of the two lists is on show. */
  var copied = false
    private set
  private val close = TextView(context).apply { typeface = Looks.signs(context); text = Looks.sign(Looks.CLOSE); textSize = 21f; gravity = Gravity.CENTER; contentDescription = "Back to the keys"; setOnClickListener { told.closes() } }

  init {
    orientation = VERTICAL
    addView(LinearLayout(context).apply {
      setPadding(px(12f), 0, px(6f), 0)
      gravity = Gravity.CENTER_VERTICAL
      addView(one, LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, px(32f)))
      addView(two, LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, px(32f)).apply { leftMargin = px(4f) })
      addView(View(context), LayoutParams(0, 1, 1f))
      addView(close, LayoutParams(px(46f), ViewGroup.LayoutParams.MATCH_PARENT))
    }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(44f)))
    addView(ScrollView(context).apply { isVerticalScrollBarEnabled = false; addView(list) }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
  }

  // As tall as the keys, so that nothing moves.
  override fun onMeasure(w: Int, h: Int) = super.onMeasure(w, MeasureSpec.makeMeasureSpec((Layouts.WHOLE * dp * size).toInt(), MeasureSpec.EXACTLY))

  private fun head(copied: Boolean, withClips: Boolean, withShots: Boolean) {
    this.copied = copied
    close.setTextColor(looks.ink)
    for ((t, on) in listOf(one to copied, two to !copied)) {
      t.setTextColor(if (on) looks.ink else looks.dim)
      t.background = if (on) GradientDrawable().apply { setColor(looks.key); cornerRadius = 16 * dp } else null
      t.isSelected = on
    }
    one.visibility = if (withClips) VISIBLE else GONE
    two.visibility = if (withShots) VISIBLE else GONE
    list.removeAllViews()
  }

  private fun nothing(say: String) = list.addView(TextView(context).apply { text = say; textSize = 16f; setTextColor(looks.dim); gravity = Gravity.CENTER; setPadding(px(24f), 0, px(24f), 0) }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(150f)))

  /** The words that were copied, the pinned ones first. */
  fun showClips(withShots: Boolean) {
    head(copied = true, withClips = true, withShots = withShots)
    val all = clips.list()
    if (all.isEmpty()) return nothing("Nothing copied yet.\nWhat you copy stays here for a day.")
    for (c in all) list.addView(LinearLayout(context).apply {
      gravity = Gravity.CENTER_VERTICAL
      background = GradientDrawable().apply { setColor(looks.key); cornerRadius = 14 * dp }
      addView(TextView(context).apply {
        text = c.text.take(300)
        textSize = 15.5f
        maxLines = 2
        ellipsize = TextUtils.TruncateAt.END
        setTextColor(looks.ink)
        gravity = Gravity.CENTER_VERTICAL
        setPadding(px(14f), px(9f), px(4f), px(9f))
        minHeight = px(46f)
        contentDescription = "Paste ${c.text.take(80)}"
        setOnClickListener { told.pasted(c) }
      }, LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
      fun sign(code: Int, colour: Int, name: String, tap: () -> Unit) = addView(TextView(context).apply { typeface = Looks.signs(context); text = Looks.sign(code); textSize = 19f; gravity = Gravity.CENTER; setTextColor(colour); contentDescription = name; setOnClickListener { tap() } }, LayoutParams(px(42f), px(46f)))
      sign(if (c.kept) Looks.PIN else Looks.PIN_OFF, if (c.kept) looks.blue else looks.dim, if (c.kept) "Unpin" else "Pin") { clips.keep(c, !c.kept) }
      sign(Looks.DROP, looks.dim, "Remove") { clips.drop(c) }
    }, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { setMargins(px(12f), px(3f), px(12f), px(3f)) })
  }

  fun show(shots: List<Shot>, withClips: Boolean) {
    head(copied = false, withClips = withClips, withShots = true)
    if (shots.isEmpty()) return nothing("No screenshots or recordings yet")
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
    setOnClickListener { told.chosen(shot) }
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
