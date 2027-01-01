package com.phonethemes.keys

import android.content.ClipData
import android.content.ClipDescription
import android.content.Intent
import android.content.res.Configuration
import android.inputmethodservice.InputMethodService
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.util.Log
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputContentInfo
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.graphics.drawable.GradientDrawable
import java.io.File

/**
 * The theme's own keyboard, for every app on the phone. What is typed never leaves the phone: the words it learns are in a file
 * of its own, and in a password or a private window it learns nothing.
 */
class KeyboardService : InputMethodService(), KeysView.Told, EmojiView.Told, Talk.Told {
  private lateinit var options: Options
  private val main = Handler(Looper.getMainLooper())
  private var worker: HandlerThread? = null
  private var back: Handler? = null
  private var board: Board? = null
  private var talk: Talk? = null

  private var page = "abc"
  /** 0: small letters, 1: one large one, 2: all large. */
  private var shift = 0
  private var shiftAt = 0L
  private var want = Want.TEXT
  private var secret = false
  private var offersHere = true
  private var mendsHere = true
  private var typesKeys = false
  private var info: EditorInfo? = null
  /** What stands in front of the cursor, as far as it matters; null: not known, has to be asked for. */
  private var front: String? = null
  private var expected = -1
  private var offer = Offer(emptyList())
  /** What space put in place of what was typed, until the next key: Back gives it back. */
  private var mended: Pair<String, String>? = null
  /** The space after a word that was chosen belongs to it: a full stop takes its place. */
  private var ownSpace = false
  private var spaceAt = 0L
  private var drew: List<String>? = null
  private var asks = 0
  private var talked = false

  /** The newest screenshots and recordings, and whether they may be shown in this field at all. */
  private lateinit var album: Album
  private var shots: List<Shot> = emptyList()
  private var shotsHere = false
  /** They have been read since this field was opened: what comes now was made just now. */
  private var shotsKnown = false
  /** They stand over the keys, until something is typed. */
  private var strip = false
  private var justMade = false
  private val sent = HashSet<String>()

  /** What was copied lately; when what was written last out of it had been copied. */
  private lateinit var clips: Clips
  private var clipsHere = false
  /** What was copied last stands over the keys, until something is typed. */
  private var clipWaits = false
  private var pastedAt = 0L

  override val language: String get() = options.language
  override val used: List<String> get() = options.emoji

  // Words, read once for each language, off the main thread

  private val guesses = HashMap<String, Guess>()
  private var learnt: Learnt? = null
  private var book: EmojiBook? = null
  private val learntFile get() = File(filesDir, "keyboard-words.txt")

  private fun lines(name: String): Sequence<String> = runCatching { assets.open("keys/$name").bufferedReader().readLines().asSequence() }.getOrDefault(emptySequence())

  private fun guess(language: String): Guess {
    val own = learnt ?: Learnt(runCatching { learntFile.takeIf { it.exists() }?.readText() }.getOrNull() ?: "").also { learnt = it }
    return guesses.getOrPut(language) {
      if (language == "en") Guess(Lexicon(lines("en.txt")), lines("next-en.txt"), lines("fix-en.txt"), lines("phrases-en.txt"), SIGNS + signsByName())
      else Guess(Lexicon(lines("$language.txt")), lines("next-$language.txt"), mends = false)
    }.also { it.learnt = own }
  }

  private fun emojis() = book ?: EmojiBook(lines("emoji.txt")).also { book = it }
  /** "camera" → 📷 */
  private fun signsByName() = HashMap<String, String>().also { m ->
    for ((_, list) in emojis().groups.dropLast(2)) for (e in list) { val name = e.words.split(' ').first(); if (name in NAMED && name !in m) m[name] = e.sign }
  }

  override fun onCreate() {
    super.onCreate()
    options = Options(this)
    album = Album(this) { readShots() }
    clips = Clips(this, { options.clips }) { main.post { copied() } }
    running = this
    worker = HandlerThread("keyboard", android.os.Process.THREAD_PRIORITY_DISPLAY).also { it.start(); back = Handler(it.looper) }
    back?.post { runCatching { guess(options.language) }.onFailure { Log.w(TAG, "words: $it") } }
  }

  override fun onDestroy() {
    if (running === this) running = null
    talk?.stop()
    album.close()
    clips.close()
    save()
    worker?.quitSafely()
    super.onDestroy()
  }

  private fun save() {
    back?.post { learnt?.takeIf { it.changed }?.let { l -> runCatching { File(filesDir, "keyboard-words.new").let { it.writeText(l.save()); it.renameTo(learntFile) } } } }
  }

  // The window

  override fun onEvaluateFullscreenMode() = false

  override fun onCreateInputView(): View {
    talk?.stop()
    return Board().also { board = it; dress() }.root
  }

  private val isDark get() = when (options.look) { "light" -> false; "dark" -> true; else -> applicationContext.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES }

  private inner class Board {
    val keys = KeysView(this@KeyboardService, this@KeyboardService).apply { small = { album.small(it) { invalidate() } } }
    val emoji = EmojiView(this@KeyboardService, this@KeyboardService).apply { visibility = View.GONE }
    val wave = TalkView(this@KeyboardService) { endTalk() }.apply { visibility = View.GONE }
    val tray = ShotsView(this@KeyboardService, album, clips, object : ShotsView.Told {
      override fun chosen(shot: Shot) = send(shot)
      override fun pasted(clip: Clip) = paste(clip)
      override fun turn(copied: Boolean) { feel(1); turnTray(copied) }
      override fun closes() { feel(1); showTray(false) }
    }).apply { visibility = View.GONE }
    val root = FrameLayout(this@KeyboardService)
    var looks = Looks(false)
    private var menu: View? = null

    init {
      root.clipChildren = false
      root.layoutDirection = View.LAYOUT_DIRECTION_LTR
      for (v in listOf(keys, emoji, wave, tray)) root.addView(v, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
      keys.onWide = { main.post { draw() } }
      // Down to the edge of the screen: where Android leaves the foot to the keyboard, its line needs room there. How much is only
      // known once it stands: it comes up with what it was last, or it would first lie too low and then jump.
      root.setPadding(0, 0, 0, options.foot)
      root.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> foot() }
      root.setOnApplyWindowInsetsListener { _, insets -> root.post { foot() }; insets }
    }

    private fun foot() {
      val insets = root.rootWindowInsets ?: return
      @Suppress("DEPRECATION")
      val line = if (Build.VERSION.SDK_INT >= 30) insets.getInsets(WindowInsets.Type.navigationBars()).bottom else insets.systemWindowInsetBottom
      val place = IntArray(2)
      root.getLocationInWindow(place)
      val free = root.rootView.height - (place[1] + root.height)
      val need = (line - free).coerceAtLeast(0)
      if (root.height > 0 && root.paddingBottom != need) root.post { root.setPadding(0, 0, 0, need); options.foot = need }
    }

    fun menu() {
      if (menu != null) return closeMenu()
      val dp = resources.displayMetrics.density
      fun round(colour: Int, by: Float) = GradientDrawable().apply { setColor(colour); cornerRadius = by * dp }
      fun line(text: String, on: Boolean, sign: Int? = null, tap: () -> Unit) = TextView(this@KeyboardService).apply {
        this.text = text
        textSize = 17f
        setTextColor(if (on) looks.blue else looks.ink)
        typeface = Looks.words(if (on) 600 else 400)
        gravity = Gravity.CENTER_VERTICAL
        setPadding((14 * dp).toInt(), 0, (14 * dp).toInt(), 0)
        if (on) background = round(looks.soft, 18f)
        if (sign != null) { typeface = Looks.signs(context); this.text = Looks.sign(sign); textSize = 23f; gravity = Gravity.CENTER; contentDescription = text }
        setOnClickListener { closeMenu(); tap() }
      }
      val list = LinearLayout(this@KeyboardService).apply {
        orientation = LinearLayout.VERTICAL
        background = round(if (looks.dark) 0xFF38383D.toInt() else 0xFFFFFFFF.toInt(), 26f)
        elevation = 12 * dp
        val p = (8 * dp).toInt()
        setPadding(p, p, p, p)
      }
      // As much as there is over the foot of the keys: a small keyboard, or a phone on its side, has lower lines.
      val lines = options.languages.size + 3
      val high = ((keys.height - 24 * dp) / lines).coerceAtMost(42 * dp).toInt()
      for (l in options.languages) list.addView(line(Layouts.NAMES[l]!!, l == options.language) { speak(l) }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, high))
      list.addView(line("Keyboard settings", false) { openSettings() }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, high))
      list.addView(line("Other keyboards", false) { getSystemService(android.view.inputmethod.InputMethodManager::class.java).showInputMethodPicker() }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, high))
      val hands = LinearLayout(this@KeyboardService)
      hands.addView(line("Emoji", false, Looks.SMILE) { smile() }, LinearLayout.LayoutParams(0, high, 1f))
      for ((side, sign) in listOf(-1 to Looks.LEFT, 0 to Looks.KEYPAD, 1 to Looks.RIGHT)) hands.addView(line(if (side < 0) "Left hand" else if (side > 0) "Right hand" else "Both hands", options.hand == side, sign) { options.hand = side; draw() }, LinearLayout.LayoutParams(0, high, 1f))
      list.addView(hands)
      val whole = FrameLayout(this@KeyboardService).apply {
        setOnClickListener { closeMenu() }
        addView(list, FrameLayout.LayoutParams((228 * dp).toInt(), ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.START).apply { leftMargin = (8 * dp).toInt(); bottomMargin = (keys.height - lines * high - 20 * dp).coerceIn(4 * dp, 60 * dp).toInt() })
      }
      root.addView(whole, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, keys.height))
      list.pivotX = 20 * dp
      list.post { list.pivotY = list.height.toFloat() }
      list.scaleX = 0.6f; list.scaleY = 0.6f; list.alpha = 0f
      list.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(260).setInterpolator(android.view.animation.OvershootInterpolator(1.1f)).start()
      menu = whole
    }

    fun closeMenu() { menu?.let(root::removeView); menu = null }
  }

  /** Its colours and size: read again each time it comes up. */
  private fun dress() {
    val b = board ?: return
    val dp = resources.displayMetrics.density
    val looks = Looks(isDark)
    val lies = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
    // On a phone on its side the keys must leave room for what is written.
    val size = if (lies) (resources.configuration.screenHeightDp * 0.52f / Layouts.WHOLE).coerceIn(0.5f, 1f) else options.size
    b.looks = looks
    b.root.background = GradientDrawable().apply { setColor(looks.board); val r = 26 * dp; cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) }
    b.keys.looks = looks; b.emoji.looks = looks; b.wave.looks = looks; b.tray.looks = looks
    b.keys.size = size; b.emoji.size = size; b.wave.size = size; b.tray.size = size
    b.keys.bubbles = options.bubbles && !secret
    window?.window?.let { w ->
      @Suppress("DEPRECATION")
      w.navigationBarColor = looks.board
      if (Build.VERSION.SDK_INT >= 29) w.isNavigationBarContrastEnforced = false
      // Android's own row under a keyboard (an arrow, and a sign for other keyboards, which our menu has): not needed.
      if (Build.VERSION.SDK_INT >= 30) runCatching { w.insetsController?.hide(WindowInsets.Type.captionBar()) }
      if (Build.VERSION.SDK_INT >= 30) w.insetsController?.setSystemBarsAppearance(if (looks.dark) 0 else android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS, android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS)
    }
  }

  private fun draw() {
    val b = board ?: return
    b.keys.hand = if (page == "pad") 0 else options.hand
    val go = goWords()
    b.keys.keys = Layouts.of(page, if (searching != null) "en" else language, if (page == "abc") shift else 0, b.keys.wideDp(), want, go.first, go.second, if (options.languages.size > 1) Layouts.NAMES[language]!! else "space", options.marks, options.digits, options.symbols)
    b.keys.slides = options.slides && page == "abc" && !secret && searching == null && want == Want.TEXT && language == "en"
    b.keys.locked = shift == 2
    b.keys.query = searching
    b.keys.invalidate()
  }

  private fun goWords(): Pair<String, Boolean> {
    if (searching != null) return "done" to true
    val i = info ?: return "" to false
    val options = i.imeOptions
    if (options and EditorInfo.IME_FLAG_NO_ENTER_ACTION != 0) return "" to false
    return when (options and EditorInfo.IME_MASK_ACTION) {
      EditorInfo.IME_ACTION_GO -> "go" to true
      EditorInfo.IME_ACTION_SEARCH -> "search" to true
      EditorInfo.IME_ACTION_SEND -> "send" to true
      EditorInfo.IME_ACTION_NEXT -> "next" to false
      EditorInfo.IME_ACTION_DONE -> "done" to true
      EditorInfo.IME_ACTION_PREVIOUS -> "back" to false
      else -> "" to false
    }
  }

  // A field

  override fun onStartInputView(i: EditorInfo, restarting: Boolean) {
    super.onStartInputView(i, restarting)
    info = i
    val type = i.inputType
    val kind = type and InputType.TYPE_MASK_CLASS
    val sort = type and InputType.TYPE_MASK_VARIATION
    val text = kind == InputType.TYPE_CLASS_TEXT
    typesKeys = type == InputType.TYPE_NULL
    secret = text && sort in listOf(InputType.TYPE_TEXT_VARIATION_PASSWORD, InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD, InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD) ||
      kind == InputType.TYPE_CLASS_NUMBER && sort == InputType.TYPE_NUMBER_VARIATION_PASSWORD
    want = when {
      kind == InputType.TYPE_CLASS_PHONE -> Want.PHONE
      kind == InputType.TYPE_CLASS_NUMBER || kind == InputType.TYPE_CLASS_DATETIME -> Want.NUMBER
      text && (sort == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || sort == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS) -> Want.EMAIL
      text && sort == InputType.TYPE_TEXT_VARIATION_URI -> Want.WEB
      else -> Want.TEXT
    }
    offersHere = options.offers && !secret && !typesKeys && want == Want.TEXT && type and InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS == 0
    mendsHere = options.mends && offersHere
    if (!restarting) {
      page = if (want == Want.NUMBER || want == Want.PHONE) "pad" else "abc"
      shift = 0
      searching = null
      spared = null
      endTalk(false)
      showTray(false)
      showEmoji(false)
    }
    startShots(restarting)
    clipsHere = options.clips && !secret && !typesKeys && want != Want.NUMBER && want != Want.PHONE && !Album.locked(this)
    if (!restarting) clipWaits = true
    front = null
    expected = i.initialSelStart
    settled()
    board?.closeMenu()
    dress()
    draw()
    capital()
    ask()
    VoiceActivity.heard?.let { VoiceActivity.heard = null; write(it) }
    back?.post { runCatching { guess(options.language) } }
  }

  override fun onFinishInputView(finishing: Boolean) {
    endTalk(false)
    board?.closeMenu()
    board?.keys?.stop()
    showTray(false)
    album.watch(false)
    save()
    super.onFinishInputView(finishing)
  }

  override fun onUpdateSelection(oldStart: Int, oldEnd: Int, start: Int, end: Int, from: Int, to: Int) {
    super.onUpdateSelection(oldStart, oldEnd, start, end, from, to)
    if (start == end && start == expected) return
    // Moved by the person or by the app.
    expected = if (start == end) start else -1
    front = null
    if (SystemClock.uptimeMillis() - typedAt > 250) settled()
    main.removeCallbacks(looksAgain)
    main.postDelayed(looksAgain, 60)
  }
  private val looksAgain = Runnable { capital(); ask() }
  private var typedAt = 0L

  private fun settled() { mended = null; ownSpace = false; drew = null }

  private val conn: InputConnection? get() = currentInputConnection
  private fun before(): String = front ?: (conn?.getTextBeforeCursor(96, 0)?.toString() ?: "").also { front = it }

  /** The letters of the word at the cursor. */
  private fun word(of: String = before()): String {
    var i = of.length
    while (i > 0 && inWord(of[i - 1])) i--
    return of.substring(i).trimStart('\'')
  }
  private fun inWord(c: Char) = c.isLetter() || c == '\'' || c == '’' || c == '\u200c' || c == '\u200d' || Layouts.isMark(c)
  private fun previous(of: String = before()): String {
    val head = of.dropLast(word(of).length)
    if (!head.endsWith(' ')) return ""
    val t = head.trimEnd(' ')
    return if (t.isEmpty() || !inWord(t.last())) "" else word(t)
  }

  // Writing

  private fun put(text: String) {
    val c = conn ?: return
    strip = false
    clipWaits = false
    typedAt = SystemClock.uptimeMillis()
    c.commitText(text, 1)
    front = front?.plus(text)?.takeLast(200)
    if (expected >= 0) expected += text.length
  }

  private fun replace(old: Int, text: String) {
    val c = conn ?: return
    c.beginBatchEdit()
    if (old > 0) take(old)
    put(text)
    c.endBatchEdit()
  }

  private fun take(n: Int) {
    strip = false
    clipWaits = false
    conn?.deleteSurroundingText(n, 0)
    front = front?.dropLast(n)
    if (expected >= 0) expected = (expected - n).coerceAtLeast(0)
    typedAt = SystemClock.uptimeMillis()
  }

  private fun learn(before: String, word: String, by: Int = 1) {
    val i = info ?: return
    if (!options.learns || secret || !offersHere || i.imeOptions and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING != 0 || word.length < 2) return
    back?.post { learnt?.learn(before, word, by) }
  }

  /** The text over the keys, asked for anew after every change. */
  private fun ask() {
    val b = board ?: return
    searching?.let { q ->
      val at = ++asks
      back?.post {
        val found = if (q.isEmpty()) options.emoji.take(5) else (listOfNotNull(SIGNS[q]) + emojis().find(q)).distinct().take(6)
        main.post { if (at == asks) { b.keys.offers = found; b.keys.fix = -1; b.keys.phrase = null; b.keys.invalidate() } }
      }
      return
    }
    val at = ++asks
    val code = code()
    if (!offersHere || page == "pad") {
      offer = Offer(listOfNotNull(code))
      show(offer)
      return
    }
    val all = before()
    val typed = word(all)
    val last = previous(all)
    drew?.let { if (typed.isEmpty() && it.size > 1) { offer = Offer(it.drop(1).take(3)); show(offer); return } }
    val language = language
    val mend = mendsHere && page == "abc"
    back?.post {
      if (at != asks) return@post
      val now = runCatching { guess(language).offer(last, typed, if (language == "en") all else "", mend) }.getOrDefault(Offer(emptyList()))
      main.post {
        if (at != asks) return@post
        offer = if (code != null && typed.isEmpty()) Offer(listOf(code)) else now
        show(offer)
      }
    }
  }

  private fun show(o: Offer) {
    val k = board?.keys ?: return
    k.offers = o.words
    k.fix = o.fix
    k.phrase = o.phrase
    k.pictures = shotsHere || clipsHere
    k.short = if (page == "abc" && searching == null) shortOf(word()) else null
    k.clip = if (clipWaits && clipsHere && code() == null && !justMade && before().isEmpty()) clips.newest()?.takeIf { System.currentTimeMillis() - it.at < NEW_MS && it.at != pastedAt }?.text else null
    k.shots = if (strip && shotsHere && code() == null && (justMade || before().isEmpty())) shots.filter { System.currentTimeMillis() - it.at < FRESH_MS && it.key !in sent }.take(6) else emptyList()
    k.invalidate()
  }

  /** A code that came in a message in the last three minutes, while the field is empty. */
  private fun code(): String? {
    if (secret && want != Want.NUMBER) return null
    val part = options.saved.getString(Options.CODE, null)?.split(' ') ?: return null
    val at = part.getOrNull(1)?.toLongOrNull() ?: return null
    if (System.currentTimeMillis() - at !in 0..180_000 || (info?.initialSelStart ?: 0) > 0 || before().isNotEmpty()) return null
    return part[0]
  }

  private fun capital() {
    if (page != "abc" || shift == 2) return
    val i = info ?: return
    val now = if (options.capitals && language == "en" && searching == null && want == Want.TEXT && !typesKeys && !secret && (conn?.getCursorCapsMode(i.inputType) ?: 0) != 0) 1 else 0
    if (now != shift) { shift = now; draw() }
  }

  // Told by the keys

  override fun down(key: Key) = feel(if (key.kind == Key.LETTER) 0 else 1)

  private fun feel(kind: Int) {
    val v = board?.root ?: return
    when (options.feel) {
      "soft" -> v.performHapticFeedback(if (Build.VERSION.SDK_INT >= 27) HapticFeedbackConstants.KEYBOARD_PRESS else HapticFeedbackConstants.KEYBOARD_TAP)
      "strong" -> v.performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS)
    }
    if (options.sound) (getSystemService(AUDIO_SERVICE) as AudioManager).playSoundEffect(if (kind == 0) AudioManager.FX_KEYPRESS_STANDARD else AudioManager.FX_KEYPRESS_SPACEBAR, 0.4f)
  }

  override fun key(id: String) {
    if (searching != null && looks(id)) return
    when (id) {
      "shift" -> {
        val now = SystemClock.uptimeMillis()
        shift = if (shift == 2) 0 else if (now - shiftAt < 320 && language == "en") 2 else if (shift == 1) 0 else 1
        shiftAt = now
        draw()
      }
      "123", "#+=", "abc" -> { page = id; draw(); if (id == "abc") capital() }
      "del" -> delete(0)
      " " -> space()
      "go" -> go()
      else -> letter(id)
    }
  }

  private fun letter(text: String) {
    if (typesKeys && text.length == 1) { sendKeyChar(text[0]); return }
    val sign = text.length == 1 && text[0] in ".,?!:;)।"
    drew = null
    if (sign) {
      if (offersHere || shortOf(word()) != null) finish()
      // The full stop comes to the word, and the space after it.
      if (ownSpace && before().endsWith(' ')) { replace(1, "$text "); ownSpace = true; mended = null; after(text); return }
    }
    ownSpace = false
    mended = null
    put(text)
    after(text)
  }

  private fun after(text: String) {
    if (shift == 1 && page == "abc") { shift = 0; draw() }
    // Back to the letters after a sign that ends something.
    if (page != "abc" && page != "pad" && text == "'") { page = "abc"; draw() }
    if (text.length == 1 && text[0] in ".?!।") capital()
    ask()
  }

  /** A word is over: what was mistyped is mended, and it is learnt. True when it was changed. */
  private fun finish(): Boolean {
    val all = before()
    val typed = word(all)
    if (typed.isEmpty()) return false
    // Taken back once with Back, it is left as it was typed.
    if (typed == spared) return false
    shortOf(typed)?.let {
      replace(typed.length, it)
      mended = typed to it
      return true
    }
    val last = previous(all)
    val fix = if (!mendsHere || typed.length > 20) null
    // What stands lit over the keys; the answer for the last letter may still be on its way, then it is asked for here.
    else if (offer.fix > 0 && offer.words.firstOrNull() == typed) offer.words.getOrNull(offer.fix)
    else runCatching { guesses[language]?.takeIf { language == "en" }?.mended(last, typed) }.getOrNull()
    if (fix != null && fix != typed) {
      replace(typed.length, fix)
      mended = typed to fix
      learn(last, fix)
      return true
    }
    learn(last, typed)
    return false
  }

  private fun space() {
    if (typesKeys) { sendKeyChar(' '); return }
    drew = null
    val now = SystemClock.uptimeMillis()
    val all = before()
    if (ownSpace && all.endsWith(' ')) { ownSpace = false; spaceAt = now; return }
    if (options.dots && !secret && want == Want.TEXT && now - spaceAt < 700 && all.endsWith(' ') && all.length > 1 && (all[all.length - 2].isLetterOrDigit() || Layouts.isMark(all[all.length - 2]))) {
      replace(1, if (language == "hi") "। " else ". ")
      spaceAt = 0
      mended = null
      capital()
      ask()
      return
    }
    spaceAt = now
    mended = null
    finish()
    put(" ")
    if (page != "abc" && page != "pad") { page = "abc"; draw() }
    capital()
    ask()
  }

  private fun delete(round: Int) {
    if (typesKeys) { sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL); return }
    val c = conn ?: return
    val all = before()
    val m = mended
    if (round == 0 && m != null && (ends(all, m.second) || ends(all, m.second + " "))) {
      // What was mended against the person's will: back to what was typed, and it is not mended again.
      replace(m.second.length + (if (all.endsWith(' ')) 1 else 0), m.first)
      if (shortOf(m.first) != null) spared = m.first else learn("", m.first, 3)
      settled()
      spaceAt = 0
      ask()
      return
    }
    settled()
    if (!c.getSelectedText(0).isNullOrEmpty()) {
      c.commitText("", 1)
      front = null
      expected = -1
    } else if (all.isEmpty()) {
      // Nothing in front that is known of: the app may still have something to take away.
      sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL)
      front = null
    } else if (round > 18) take(wordBack(all)) else take(lastSign(all))
    capital()
    ask()
  }

  /** [all] is only the last part of what is written: something long may begin before it. */
  private fun ends(all: String, text: String) = if (text.length <= all.length) all.endsWith(text) else all.length >= 60 && text.endsWith(all)

  /** What a short word of the person's own stands for ("adr"). */
  private fun shortOf(typed: String): String? = if (typed.isEmpty() || secret || typesKeys) null else options.shorts[typed.lowercase()]

  private var spared: String? = null

  private fun wordBack(all: String): Int {
    var i = all.length
    while (i > 0 && all[i - 1].isWhitespace()) i--
    while (i > 0 && !all[i - 1].isWhitespace()) i--
    return all.length - i
  }

  /** How many chars the last thing to be seen has: an emoji is several, in Telugu and Hindi one sign goes at a time. */
  private fun lastSign(all: String): Int {
    val last = all.last()
    if (language != "en" && (last.isLetter() || Layouts.isMark(last))) return 1
    val by = android.icu.text.BreakIterator.getCharacterInstance()
    by.setText(all)
    val end = by.last()
    val start = by.previous()
    return if (start == android.icu.text.BreakIterator.DONE) 1 else (end - start).coerceAtLeast(1)
  }

  override fun again(id: String, round: Int) { feel(1); if (searching != null) looks("del") else delete(round) }

  private fun go() {
    if (typesKeys) { sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER); return }
    if (mendsHere || shortOf(word()) != null) finish() else word().let { if (it.isNotEmpty()) learn(previous(), it) }
    settled()
    val i = info
    val action = (i?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
    if (i?.actionLabel != null && i.actionId != 0) conn?.performEditorAction(i.actionId)
    else if (i != null && i.imeOptions and EditorInfo.IME_FLAG_NO_ENTER_ACTION == 0 && action != EditorInfo.IME_ACTION_NONE && action != EditorInfo.IME_ACTION_UNSPECIFIED) conn?.performEditorAction(action)
    else if (i != null && i.inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE != 0) put("\n")
    else sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER)
    front = null
    main.removeCallbacks(looksAgain)
    main.postDelayed(looksAgain, 80)
  }

  override fun offer(at: Int) {
    feel(1)
    searching?.let { board?.keys?.offers?.getOrNull(at)?.let { emoji(it) }; return }
    if (at == KeysView.PHRASE) {
      val said = offer.phrase ?: return
      settled()
      put(said.trimEnd() + " ")
      ownSpace = true
      capital()
      ask()
      return
    }
    val chosen = offer.words.getOrNull(at) ?: return
    val all = before()
    val typed = word(all)
    val drawnNow = drew
    settled()
    if (drawnNow != null && all.endsWith(' ')) {
      // Another reading of what was drawn, in place of the first.
      val was = word(all.dropLast(1))
      replace(was.length + 1, "$chosen ")
      learn(previous(all.dropLast(1)), chosen)
    } else {
      val last = previous(all)
      // The one in quotation marks: as it was typed, now and later.
      val keeps = offer.typed && at == 0
      val digits = chosen.all { it.isDigit() }
      replace(typed.length, if (digits) chosen else "$chosen ")
      if (digits) options.saved.edit().remove(Options.CODE).apply() else learn(last, chosen, if (keeps) 3 else 1)
      ownSpace = !digits
      if (shift == 1) shift = 0
      draw()
      capital()
      ask()
      return
    }
    ownSpace = true
    capital()
    ask()
  }

  override fun drawn(x: FloatArray, y: FloatArray, n: Int) {
    val b = board ?: return
    val middles = b.keys.middles()
    val wide = b.keys.keyWidth()
    if (drew != null || ownSpace) Unit else if (word().isNotEmpty()) { finish(); put(" ") }
    val last = word(before().trimEnd(' '))
    val at = ++asks
    back?.post {
      val g = runCatching { guess("en") }.getOrNull() ?: return@post
      g.keysAt(middles, wide)
      val found = runCatching { g.drawn(last, x, y, n) }.getOrDefault(emptyList())
      main.post {
        if (at != asks || found.isEmpty()) return@post
        val large = shift
        val list = found.map { if (large == 2) it.uppercase() else if (large == 1) it.replaceFirstChar(Char::uppercaseChar) else it }
        val front = before()
        if (front.isNotEmpty() && (front.last().isLetterOrDigit() || front.last() in ".,?!")) put(" ")
        put(list[0] + " ")
        learn(last, found[0])
        ownSpace = true
        mended = null
        if (shift == 1) { shift = 0; draw() }
        drew = list
        capital()
        ask()
      }
    }
  }

  override fun cursor(steps: Int, lines: Int) {
    settled()
    repeat(kotlin.math.abs(steps)) { sendDownUpKeyEvents(if (steps > 0) KeyEvent.KEYCODE_DPAD_RIGHT else KeyEvent.KEYCODE_DPAD_LEFT) }
    repeat(kotlin.math.abs(lines)) { sendDownUpKeyEvents(if (lines > 0) KeyEvent.KEYCODE_DPAD_DOWN else KeyEvent.KEYCODE_DPAD_UP) }
    front = null
    if (options.feel != "off" && steps != 0) board?.root?.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
  }
  override fun cursorEnds() { front = null; draw(); main.postDelayed(looksAgain, 60) }

  override fun bothHands() { options.hand = 0; draw() }
  override fun menu() { feel(1); board?.menu() }
  override fun smile() { feel(1); searching = null; showEmoji(true) }

  private fun speak(language: String) {
    options.language = language
    page = "abc"
    shift = 0
    settled()
    back?.post { runCatching { guess(language) }; main.post { ask() } }
    draw()
    capital()
  }

  private fun openSettings() {
    requestHideSelf(0)
    runCatching {
      startActivity(packageManager.getLaunchIntentForPackage(packageName)!!.setAction(Intent.ACTION_VIEW).putExtra("phonethemes.page", "keyboard").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }.onFailure { Log.w(TAG, "settings: $it") }
  }

  // Screenshots and recordings

  private fun startShots(restarting: Boolean) {
    val action = (info?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
    shotsHere = Build.VERSION.SDK_INT >= 33 && options.shots && !secret && !typesKeys && want == Want.TEXT && !Album.locked(this)
    if (!restarting) {
      // Where something is looked for, nobody sends a picture: there they come only by their sign.
      strip = action != EditorInfo.IME_ACTION_SEARCH && action != EditorInfo.IME_ACTION_GO
      justMade = false
      shotsKnown = false
    }
    val sees = shotsHere && Album.allowed(this)
    album.watch(sees)
    if (sees) readShots() else shots = emptyList()
  }

  private fun readShots() = album.read(48) { list ->
    if (!shotsHere) return@read
    val old = shots.map { it.key }.toSet()
    // Taken while the keyboard is open: over the keys at once, whatever is written already.
    if (shotsKnown && list.isNotEmpty() && list[0].key !in old && System.currentTimeMillis() - list[0].at < 120_000) { strip = true; justMade = true }
    shotsKnown = true
    val same = list.size == shots.size && list.all { it.key in old }
    shots = list
    show(offer)
    if (!same && board?.tray?.let { it.visibility == View.VISIBLE && !it.copied } == true) fillTray(false)
  }

  override fun pictures() {
    feel(1)
    // The list looked at last; pictures that may not be seen are asked for only where nothing was copied.
    val sees = shotsHere && Album.allowed(this)
    if (!sees && (!clipsHere || clips.list().isEmpty()) && shotsHere) return PicturesActivity.open(this)
    showTray(true, !sees || clipsHere && options.saved.getBoolean("trayCopied", false))
  }

  private fun turnTray(copied: Boolean) {
    if (!copied && !Album.allowed(this)) return PicturesActivity.open(this)
    options.saved.edit().putBoolean("trayCopied", copied).apply()
    fillTray(copied)
  }

  private fun fillTray(copied: Boolean) { board?.tray?.let { if (copied) it.showClips(shotsHere) else it.show(shots, clipsHere) } }

  /** Something was copied, pinned or taken out. */
  private fun copied() {
    val b = board ?: return
    if (b.tray.visibility == View.VISIBLE && b.tray.copied) fillTray(true)
    if (before().isEmpty()) clipWaits = true
    show(offer)
  }

  override fun clip() { clips.newest()?.let(::paste) }

  private fun paste(clip: Clip) {
    feel(1)
    showTray(false)
    settled()
    pastedAt = clip.at
    put(clip.text)
    capital()
    ask()
  }

  override fun short() {
    val typed = word()
    val whole = shortOf(typed) ?: return
    feel(1)
    settled()
    // No space where a space has no place.
    val apart = want == Want.TEXT
    replace(typed.length, if (apart) "$whole " else whole)
    ownSpace = apart
    if (shift == 1) { shift = 0; draw() }
    capital()
    ask()
  }

  private fun showTray(on: Boolean, copied: Boolean = false) {
    val b = board ?: return
    if (!on && b.tray.visibility != View.VISIBLE) return
    if (on) fillTray(copied)
    b.tray.visibility = if (on) View.VISIBLE else View.GONE
    b.keys.visibility = if (on) View.INVISIBLE else View.VISIBLE
  }

  override fun shot(shot: Shot) = send(shot)

  /** Into the field, where the app takes such a thing from a keyboard; else by its own page for what is shared. */
  private fun send(shot: Shot) {
    feel(1)
    showTray(false)
    val i = info ?: return
    val uri = Handing.of(this, shot)
    val takes = i.contentMimeTypes?.any { ClipDescription.compareMimeTypes(shot.type, it) } == true
    val inside = takes && runCatching {
      conn?.commitContent(InputContentInfo(uri, ClipDescription(shot.name, arrayOf(shot.type)), null), InputConnection.INPUT_CONTENT_GRANT_READ_URI_PERMISSION, null)
    }.getOrNull() == true
    Log.i(TAG, "keyboard: ${if (shot.film) "recording" else "screenshot"} ${if (inside) "taken by the field" else if (takes) "refused by the field" else "shared, the field takes none"}")
    if (inside || share(i.packageName ?: "", shot, uri)) sent += shot.key
    show(offer)
  }

  private fun share(to: String, shot: Shot, uri: android.net.Uri): Boolean {
    val what = Intent(Intent.ACTION_SEND).setType(shot.type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    what.clipData = ClipData.newRawUri("", uri)
    val there = Intent(what).setPackage(to)
    val ours = to == packageName
    // The second copy of an app belongs to another user of the phone, whom only the phone's own list reaches.
    val copy = currentInputBinding?.uid?.let { it / 100_000 != android.os.Process.myUid() / 100_000 } == true
    val knows = !copy && to.isNotEmpty() && runCatching { packageManager.queryIntentActivities(there, 0).any { it.activityInfo.exported } }.getOrDefault(false)
    return runCatching {
      // Our own Messages puts it into the chat that is open.
      startActivity(if (knows) there.putExtra("phonethemes.here", ours) else Intent.createChooser(what, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      if (!(ours && knows)) requestHideSelf(0)
    }.onFailure { Log.w(TAG, "keyboard: not shared: $it") }.isSuccess
  }

  // Emoji

  /** What is looked for among the emoji; null while nothing is. */
  private var searching: String? = null

  private fun showEmoji(on: Boolean) {
    val b = board ?: return
    if (on && b.emoji.book == null) back?.post { val e = emojis(); main.post { b.emoji.book = e } } else if (on) b.emoji.fresh()
    b.emoji.visibility = if (on) View.VISIBLE else View.GONE
    b.keys.visibility = if (on) View.INVISIBLE else View.VISIBLE
  }

  override fun emoji(sign: String) {
    feel(1)
    settled()
    if (typesKeys) return
    put(sign)
    options.emoji = (listOf(sign) + options.emoji.filter { it != sign }).take(40)
  }
  override fun letters() { feel(1); showEmoji(false); page = if (want == Want.NUMBER || want == Want.PHONE) "pad" else "abc"; draw(); capital(); ask() }
  override fun search() { feel(1); searching = ""; page = "abc"; shift = 0; showEmoji(false); draw(); ask() }
  override fun delete(round: Int, fromEmoji: Boolean) { feel(1); delete(round) }

  /** A key while an emoji is looked for: it goes to the search. */
  private fun looks(id: String): Boolean {
    val q = searching ?: return false
    when (id) {
      "go" -> { searching = null; draw(); capital(); ask(); return true }
      "123", "#+=", "abc", "shift" -> return false
      "del" -> if (q.isEmpty()) { searching = null; showEmoji(true); return true } else searching = q.dropLast(1)
      else -> searching = q + id.lowercase()
    }
    board?.keys?.query = searching
    ask()
    return true
  }

  // Speaking

  override fun mic() {
    feel(1)
    val b = board ?: return
    settled()
    if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) return VoiceActivity.open(this, TONGUES[language]!!)
    word(before()).let { if (it.isNotEmpty() || before().isNotEmpty() && !before().last().isWhitespace()) put(" ") }
    talked = true
    b.keys.visibility = View.INVISIBLE
    b.emoji.visibility = View.GONE
    b.wave.loud = 0f
    b.wave.visibility = View.VISIBLE
    (talk ?: Talk(this, this).also { talk = it }).start(TONGUES[language]!!)
  }

  override fun said(text: String, whole: Boolean) {
    val c = conn ?: return
    val shown = if (before().isEmpty()) text.replaceFirstChar(Char::uppercaseChar) else text
    if (whole) c.commitText("$shown ", 1) else c.setComposingText(shown, 1)
    if (whole) front = null
    expected = -1
  }
  override fun loud(part: Float) { board?.wave?.loud = part }
  override fun over(asks: Boolean) {
    endTalk(false)
    if (asks) VoiceActivity.open(this, TONGUES[language]!!)
  }

  private fun endTalk(asked: Boolean = true) {
    if (!talked) return
    talked = false
    talk?.stop()
    conn?.finishComposingText()
    front = null
    board?.wave?.visibility = View.GONE
    if (board?.emoji?.visibility != View.VISIBLE) board?.keys?.visibility = View.VISIBLE
    if (asked) feel(1)
    capital()
    ask()
  }

  private fun write(text: String) {
    val front = before()
    put((if (front.isNotEmpty() && !front.last().isWhitespace()) " " else "") + text + " ")
    capital()
    ask()
  }

  companion object {
    private var running: KeyboardService? = null
    /** The words it has learnt are to be forgotten: also those in memory. */
    fun forget() { running?.let { s -> s.back?.post { s.learnt = Learnt("").also { l -> s.guesses.values.forEach { it.learnt = l } } } } }
    fun forgetClips() { running?.let { s -> s.main.post { s.clips.forget() } } }
    /** So long what was copied stands over the keys by itself. */
    private const val NEW_MS = 5 * 60_000L
    /** So long a screenshot is new. */
    private const val FRESH_MS = 3600_000L
    private const val TAG = "PhoneThemes"
    private val TONGUES = mapOf("en" to "en-IN", "te" to "te-IN", "hi" to "hi-IN")
    private val SIGNS = mapOf(
      "love" to "❤️", "happy" to "😊", "birthday" to "🎂", "party" to "🎉", "lol" to "😂", "haha" to "😂", "ok" to "👌", "okay" to "👌", "thanks" to "🙏", "thank" to "🙏", "please" to "🙏", "namaste" to "🙏", "night" to "🌙", "morning" to "☀️",
      "good" to "👍", "yes" to "👍", "no" to "👎", "call" to "📞", "home" to "🏠", "car" to "🚗", "food" to "🍛", "lunch" to "🍛", "dinner" to "🍽️", "tea" to "☕", "coffee" to "☕", "cake" to "🎂", "rain" to "🌧️", "cricket" to "🏏", "sad" to "😢", "cry" to "😭",
      "angry" to "😡", "sorry" to "😔", "congratulations" to "🎉", "congrats" to "🎉", "money" to "💰", "sleep" to "😴", "sun" to "☀️", "fire" to "🔥", "heart" to "❤️", "kiss" to "😘", "wow" to "😮", "hi" to "👋", "hello" to "👋", "bye" to "👋", "super" to "👌", "diwali" to "🪔", "gift" to "🎁",
      "flowers" to "💐", "flower" to "🌸", "rose" to "🌹", "train" to "🚆", "bus" to "🚌", "flight" to "✈️", "movie" to "🎬", "music" to "🎵", "song" to "🎵", "work" to "💼", "office" to "🏢", "school" to "🏫", "doctor" to "🩺", "baby" to "👶", "india" to "🇮🇳",
    )
    /** Names of emoji that are what a person means by the word. */
    private val NAMED = "camera pizza mango banana apple grapes strawberry tomato bread egg rice popcorn doughnut chocolate dog cat tiger lion monkey elephant horse cow fish rocket airplane ambulance bicycle umbrella guitar violin trophy medal books laptop battery key lock bell balloon crown ring glasses rainbow star moon snowflake volcano hospital hotel bank factory".split(' ').toSet()
  }
}
