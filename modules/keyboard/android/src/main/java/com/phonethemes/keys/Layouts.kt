package com.phonethemes.keys

/** A key: what it writes (or what it does, in words), what stands on it, and its place in dp. [digit]: small in its corner, written when it is held. [smile]: small over it; held, it opens the emoji. */
class Key(val id: String, val face: String, val x: Float, val y: Float, val w: Float, val h: Float, val kind: Int = LETTER, val sign: Boolean = false, val digit: String = "", val smile: Boolean = false) {
  companion object { const val LETTER = 0; const val OTHER = 1; const val SPACE = 2; const val GO = 3; const val LIT = 4 }
}

/** What the field in the app wants to be filled with. */
enum class Want { TEXT, EMAIL, WEB, NUMBER, PHONE }

object Layouts {
  val NAMES = linkedMapOf("en" to "English", "te" to "తెలుగు", "hi" to "हिन्दी")

  private fun row(text: String) = text.split(' ')
  private val PAGES = mapOf(
    "en" to listOf(row("q w e r t y u i o p"), row("a s d f g h j k l"), row("z x c v b n m")),
    "te" to listOf(row("ౌ ై ా ీ ూ బ హ గ ద జ డ"), row("ో ే ్ ి ు ప ర క త చ ట"), row("ె మ న వ ల స య ం")),
    "TE" to listOf(row("ఔ ఐ ఆ ఈ ఊ భ ఙ ఘ ధ ఝ ఢ"), row("ఓ ఏ అ ఇ ఉ ఫ ఱ ఖ థ ఛ ఠ"), row("ఎ ణ ఒ ళ శ ష ఞ ః")),
    "hi" to listOf(row("ौ ै ा ी ू ब ह ग द ज ड"), row("ो े ् ि ु प र क त च ट"), row("ं म न व ल स य ़")),
    "HI" to listOf(row("औ ऐ आ ई ऊ भ ङ घ ध झ ढ"), row("ओ ए अ इ उ फ ऋ ख थ छ ठ"), row("ँ ण ञ ृ ः श ष ।")),
    "123" to listOf(row("1 2 3 4 5 6 7 8 9 0"), row("- / : ; ( ) ₹ & @ \""), row(". , ? ! '")),
    "#+=" to listOf(row("[ ] { } # % ^ * + ="), row("_ \\ | ~ < > € £ $ ·"), row(". , ? ! '")),
  )

  /** What a held key offers beside its own letter. */
  val MORE: Map<String, List<String>> = mapOf(
    "e" to "é è ê ë ē", "a" to "á à â ä ã å ā æ", "i" to "í ì î ï ī", "o" to "ó ò ô ö õ ø ō œ", "u" to "ú ù û ü ū", "s" to "ś š ß", "n" to "ñ ń", "c" to "ç ć č",
    "y" to "ÿ", "z" to "ž ź ż", "l" to "ł", "0" to "°", "-" to "– — •", "/" to "\\", "₹" to "$ € £ ¥ ₩", "&" to "§", "\"" to "” “ „ » «", "," to "; : ' \" - ( )", "." to "? ! … : ; .com .in", "?" to "¿", "!" to "¡", "'" to "’ ‘ `", "%" to "‰", "=" to "≠ ≈",
    "ో" to "ొ", "ు" to "ృ", "ం" to "ఁ", "క" to "క్ష", "స" to "శ్ర", "జ" to "జ్ఞ", "త" to "త్ర", "ो" to "ॉ", "े" to "ॅ", "क" to "क्ष", "ज" to "ज्ञ", "त" to "त्र", "स" to "श्र", "र" to "ऱ",
    "।" to ". ? ! ॥", "ु" to "ृ",
  ).mapValues { it.value.split(' ') }
  /** The sign on a letter for a finger that rests (look 1, chosen by the owner on 1 January), and those beside it. */
  val SIGNS: Map<String, List<String>> = mapOf(
    "a" to "@", "s" to "#", "d" to "₹ $ € £", "f" to "_ / \\", "g" to "& §", "h" to "- – —", "j" to "+ = %", "k" to "( [ {", "l" to ") ] }",
    "z" to "* ° ~", "x" to "\" “ ”", "c" to "'", "v" to ": , .", "b" to "; |", "n" to "!", "m" to "? … ¿",
  ).mapValues { it.value.split(' ') }
  private val DIGITS = mapOf("te" to "౧౨౩౪౫౬౭౮౯౦", "hi" to "१२३४५६७८९०")
  fun more(id: String, language: String): List<String> {
    val own = MORE[id.lowercase()]?.let { l -> if (id.length == 1 && id[0].isUpperCase()) l.map { it.uppercase() } else l } ?: emptyList()
    val digit = if (id.length == 1 && id[0].isDigit()) DIGITS[language]?.let { listOf(it[(id[0] - '0' + 9) % 10].toString()) } ?: emptyList() else emptyList()
    val list = digit + own
    return if (list.isEmpty()) emptyList() else listOf(id) + list
  }

  const val TOP = 50f
  const val STEP = 54f
  const val TALL = 43f
  /** Down to the foot of the keys. */
  const val WHOLE = 266f

  /**
   * [page]: "abc", "123", "#+=" or "pad"; [language]: its letters; [go]: what the return key says, "" for its arrow; [act]: it is
   * blue; [space]: the words on the space bar; [marks]: a comma and a full stop beside it; [digits]: a number on each key of the
   * top row; [symbols]: a sign on each of the letters under it. Places for a board of [wide] dp.
   */
  fun of(page: String, language: String, shift: Int, wide: Float, want: Want, go: String, act: Boolean, space: String, marks: Boolean = true, digits: Boolean = true, symbols: Boolean = true): List<Key> {
    if (page == "pad") return pad(wide, want, go, act)
    val out = ArrayList<Key>(40)
    val g = 6f
    val x0 = 6f
    val room = wide - 2 * x0
    val abc = page == "abc"
    val latin = language == "en"
    val rows = if (!abc) PAGES[page]!! else if (latin || shift == 0) PAGES[language]!! else PAGES[language.uppercase()]!!
    val up = abc && latin && shift > 0
    fun sign(c: String) = if (symbols) SIGNS[c]?.first().orEmpty() else ""
    val w = (room - g * (rows[0].size - 1)) / rows[0].size
    for ((j, row) in rows.withIndex()) {
      val y = TOP + j * STEP
      fun add(c: String, x: Float, width: Float, digit: String = "") { val t = if (up) c.uppercase() else c; out += Key(t, if (t.length == 1 && isMark(t[0])) "◌$t" else t, x, y, width, TALL, digit = digit) }
      if (j < 2) {
        val off = (room - (row.size * w + (row.size - 1) * g)) / 2
        row.forEachIndexed { i, c -> add(c, x0 + off + i * (w + g), w, if (!abc || !latin) "" else if (j == 0) (if (digits) "${(i + 1) % 10}" else "") else sign(c)) }
        continue
      }
      val many = row.size > 7
      val side = if (many) w * 1.2f else w * 1.28f + 4
      val gap = if (many) g else 12f
      val width = (room - 2 * side - 2 * gap - (row.size - 1) * g) / row.size
      row.forEachIndexed { i, c -> add(c, x0 + side + gap + i * (width + g), width, if (abc && latin) sign(c) else "") }
      out += if (abc) Key("shift", "", x0, y, side, TALL, if (shift > 0) Key.LIT else Key.OTHER)
      else Key(if (page == "123") "#+=" else "123", if (page == "123") "#+=" else "123", x0, y, side, TALL, Key.OTHER)
      out += Key("del", Looks.sign(Looks.BACK), x0 + room - side, y, side, TALL, Key.OTHER, sign = true)
    }
    val y = TOP + 3 * STEP
    // The smile is on the comma key (look 5, chosen by the owner on 31 Dec): the space bar keeps its length, and no row is needed under the keys.
    // An address needs its signs at hand; all else a comma before the space bar and a full stop after it.
    val signs = when (want) { Want.EMAIL -> listOf("@", "."); Want.WEB -> listOf("/", "."); else -> if (marks && abc) listOf(if (language == "hi") "।" else ".") else emptyList() }
    val comma = marks && abc && want == Want.TEXT
    val s = room * if (comma) 0.2f else 0.241f
    out += Key(if (abc) "123" else "abc", if (abc) "123" else if (latin) "ABC" else if (language == "te") "అఆఇ" else "अआइ", x0, y, s, TALL, Key.OTHER)
    var x = x0 + s + g
    val end = x0 + room - s - g
    val sw = if (signs.isEmpty()) 0f else w * 1.12f
    if (comma) { out += Key(",", ",", x, y, sw, TALL, smile = true); x += sw + g }
    val signsWide = signs.sumOf { ((if (it.length > 1) sw * 1.5f else sw) + g).toDouble() }.toFloat()
    out += Key(" ", space, x, y, end - x - signsWide, TALL, Key.SPACE)
    x = end - signsWide + g
    for (c in signs) { val cw = if (c.length > 1) sw * 1.5f else sw; out += Key(c, c, x, y, cw, TALL); x += cw + g }
    out += goKey(go, act, x0 + room - s, y, s)
    return out
  }

  private fun goKey(go: String, act: Boolean, x: Float, y: Float, w: Float, h: Float = TALL) =
    Key("go", go.ifEmpty { Looks.sign(Looks.RETURN) }, x, y, w, h, if (act) Key.GO else Key.OTHER, sign = go.isEmpty())

  private fun pad(wide: Float, want: Want, go: String, act: Boolean): List<Key> {
    val out = ArrayList<Key>()
    val g = 7f
    val x0 = 7f
    val w = (wide - 2 * x0 - 3 * g) / 4
    val h = 49f
    val step = 56f
    val rows = if (want == Want.PHONE) listOf("1 2 3", "4 5 6", "7 8 9", "* 0 #") else listOf("1 2 3", "4 5 6", "7 8 9", ". 0 ,")
    val last = if (want == Want.PHONE) listOf("del", "+", " ", "go") else listOf("del", "-", " ", "go")
    for (j in 0..3) {
      val y = 26f + j * step
      row(rows[j]).forEachIndexed { i, c -> out += Key(c, c, x0 + i * (w + g), y, w, h, if (c[0].isDigit()) Key.LETTER else Key.OTHER) }
      val x = x0 + 3 * (w + g)
      out += when (last[j]) {
        "del" -> Key("del", Looks.sign(Looks.BACK), x, y, w, h, Key.OTHER, sign = true)
        "go" -> goKey(go, act, x, y, w, h)
        " " -> Key(" ", "space", x, y, w, h, Key.OTHER)
        else -> Key(last[j], last[j], x, y, w, h, Key.OTHER)
      }
    }
    return out
  }

  /** A sign that belongs over, under or beside another letter: alone it is shown with a round of dots. */
  fun isMark(c: Char) = Character.getType(c).let { it == Character.NON_SPACING_MARK.toInt() || it == Character.COMBINING_SPACING_MARK.toInt() }
}
