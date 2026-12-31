package com.phonethemes.keys

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.MotionEvent
import android.view.View
import kotlin.math.max
import kotlin.math.sin

/** Speaking in place of typing, by the phone's own speech service. */
class Talk(private val context: Context, private val told: Told) : RecognitionListener {
  interface Told {
    /** [whole]: this is what was said; else it may still change. */
    fun said(text: String, whole: Boolean)
    fun loud(part: Float)
    /** It has ended. [asks]: the microphone is not allowed, or the service can't be used from here: the page for that is needed. */
    fun over(asks: Boolean)
  }

  private var ears: SpeechRecognizer? = null
  private var language = "en-IN"
  private var heard = false
  private var tries = 0

  fun start(language: String) {
    stop()
    this.language = language
    heard = false
    tries = 0
    listen()
  }

  private fun listen() {
    runCatching {
      if (!SpeechRecognizer.isRecognitionAvailable(context)) { told.over(true); return }
      ears = (ears ?: SpeechRecognizer.createSpeechRecognizer(context)).also {
        it.setRecognitionListener(this)
        it.startListening(ask(language).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
      }
    }.onFailure { stop(); told.over(true) }
  }

  fun stop() {
    ears?.let { runCatching { it.cancel(); it.destroy() } }
    ears = null
  }

  override fun onPartialResults(partial: Bundle?) { first(partial)?.let { heard = true; told.said(it, false) } }
  override fun onResults(results: Bundle?) {
    first(results)?.let { heard = true; told.said(it, true) }
    // It goes on listening until the person ends it, or says nothing more.
    if (ears != null) listen()
  }

  private fun first(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }

  override fun onError(error: Int) {
    if (ears == null) return
    if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY && tries++ < 1) { stop(); listen(); return }
    stop()
    val quiet = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
    told.over(!quiet && !heard)
  }

  override fun onRmsChanged(rms: Float) = told.loud(((rms + 2) / 12).coerceIn(0f, 1f))
  override fun onReadyForSpeech(params: Bundle?) {}
  override fun onBeginningOfSpeech() {}
  override fun onBufferReceived(buffer: ByteArray?) {}
  override fun onEndOfSpeech() {}
  override fun onEvent(type: Int, params: Bundle?) {}

  companion object {
    fun ask(language: String): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
      .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, "com.phonethemes.launcher")
  }
}

/** While the phone listens: waves that follow the voice. A tap ends it. */
@SuppressLint("ViewConstructor")
class TalkView(context: Context, private val ends: () -> Unit) : View(context) {
  var looks = Looks(false)
  var size = 1f
  var low = true
  var loud = 0f
  private var shown = 0f
  private val dp = resources.displayMetrics.density
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val words = Looks.paint(Looks.words())
  private val signs = Looks.paint(Looks.signs(context))
  private val box = RectF()

  override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(MeasureSpec.getSize(w), ((if (low) Layouts.WHOLE else 266f) * dp * size).toInt())

  override fun onDraw(canvas: Canvas) {
    shown += (loud - shown) * 0.2f
    val t = System.nanoTime() / 1e9
    val n = 27
    val mid = height * 0.42f
    for (i in 0 until n) {
      val from = 1 - kotlin.math.abs(i - n / 2) / (n / 2f)
      val h = (6 + (16 + 74 * shown) * from * (0.45f + 0.55f * sin(t * 7 + i * 0.9).toFloat().let { it * it })) * dp
      val x = width / 2f + (i - n / 2) * 9 * dp
      fill.color = looks.blue
      fill.alpha = (110 + 145 * from).toInt()
      box.set(x - 2.4f * dp, mid - h / 2, x + 2.4f * dp, mid + h / 2)
      canvas.drawRoundRect(box, 3 * dp, 3 * dp, fill)
    }
    words.textSize = 16 * dp
    words.color = looks.dim
    canvas.drawText("Speak now", width / 2f, max(24 * dp, height * 0.14f), words)
    fill.color = looks.key
    canvas.drawCircle(width / 2f, height - 62 * dp, 27 * dp, fill)
    signs.textSize = 26 * dp
    signs.color = looks.ink
    canvas.drawText(Looks.sign(Looks.KEYPAD), width / 2f, height - 62 * dp - (signs.ascent() + signs.descent()) / 2, signs)
    if (isShown) postInvalidateOnAnimation()
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(e: MotionEvent): Boolean {
    if (e.actionMasked == MotionEvent.ACTION_UP) ends()
    return true
  }
}
