package com.phonethemes.keys

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min

/** What stands over the keys. [fix]: the one that space takes in place of what was typed; [typed]: the first is what was typed. */
data class Offer(val words: List<String>, val fix: Int = -1, val typed: Boolean = false, val phrase: String? = null)

/**
 * Guesses words: what comes next, how a word goes on, what was meant by a mistyped one, and which word a finger drew. Nothing in
 * here knows of Android, so that it can be run anywhere; the work is done off the main thread.
 *
 * [nexts]: "word next next …", "" (an empty first word) for the start; [fixes]: "wrong TAB right"; [phrases]: whole sentences.
 */
class Guess(
  private val lexicon: Lexicon,
  nexts: Sequence<String> = emptySequence(),
  fixes: Sequence<String> = emptySequence(),
  phrases: Sequence<String> = emptySequence(),
  private val signs: Map<String, String> = emptyMap(),
  /** Only where a letter is a key: English. */
  private val mends: Boolean = true,
  var learnt: Learnt = Learnt(),
) {
  private val next = HashMap<String, List<String>>()
  private val fixed = HashMap<String, String>()
  private val whole: List<String>

  init {
    for (line in nexts) line.split(' ').let { next[it[0].trim('"')] = it.drop(1).filter(String::isNotEmpty) }
    for (line in fixes) line.split('\t').let { if (it.size == 2) fixed[it[0]] = it[1] }
    whole = phrases.filter { it.isNotBlank() }.toList()
  }

  private fun known(low: String, typed: String = low): Boolean {
    val i = lexicon.at(low)
    return i >= 0 && (!lexicon.weak(i) || lexicon.often(i) >= 33) || learnt.times(typed) >= 2 || learnt.times(low) >= 2
  }

  /** In the letters that the person began with: "Teh" → "The", "TEH" → "THE". */
  private fun like(typed: String, word: String) = when {
    typed.length > 1 && typed.all { !it.isLetter() || it.isUpperCase() } && typed.any(Char::isLetter) -> word.uppercase()
    typed.firstOrNull()?.isUpperCase() == true -> word.replaceFirstChar(Char::uppercaseChar)
    else -> word
  }

  /** [before]: the word in front of it; [typed]: the letters so far, "" between two words; [line]: all that stands in front, for whole phrases. */
  fun offer(before: String, typed: String, line: String = "", mend: Boolean = true): Offer {
    val phrase = phrase(line)
    if (typed.isEmpty()) return Offer(nexts(before).take(3), phrase = phrase)
    val low = typed.lowercase()
    val fix = if (mends && mend) mended(before, typed, low) else null
    val on = onwards(before, low).map { like(typed, it) }.filter { it != typed && it != fix }
    if (fix != null) return Offer(listOf(typed, fix) + on.take(1), fix = 1, typed = true, phrase = phrase)
    val sign = signs[low]
    val words = (on.take(if (sign != null) 2 else 3)).toMutableList()
    if (sign != null) words += sign
    return Offer(words, phrase = phrase)
  }

  fun nexts(before: String): List<String> {
    val own = learnt.after(before).entries.filter { it.value > 1 }.sortedByDescending { it.value }.map { it.key }
    val low = before.lowercase()
    return (own + (next[low] ?: emptyList()) + (next[""] ?: emptyList())).distinctBy { it.lowercase() }.filter { it.lowercase() != low }.map { if (before.isEmpty()) it.replaceFirstChar(Char::uppercaseChar) else it }
  }

  private fun onwards(before: String, low: String): List<String> {
    val near = next[before.lowercase()] ?: emptyList()
    val own = learnt.after(before)
    val best = ArrayList<Pair<String, Double>>()
    fun add(word: String, score: Double) {
      if (best.size < 6) best += word to score
      else {
        val worst = best.indices.minByOrNull { best[it].second }!!
        if (best[worst].second < score) best[worst] = word to score
      }
    }
    var i = lexicon.from(low)
    while (i < lexicon.size) {
      val key = lexicon.key(i)
      if (!key.startsWith(low)) break
      if (key.length > low.length || lexicon.word(i) != key) {
        val word = lexicon.word(i)
        add(word, lexicon.often(i) / 10.0 - (key.length - low.length) * 0.04 + (if (word in near) 2.3 else 0.0) + bonus(word, own) - if (lexicon.weak(i)) 0.6 else 0.0)
      }
      i++
    }
    for ((word, n) in learnt.starting(low)) if (best.none { it.first == word }) add(word, 3.4 + ln(n.toDouble()) + bonus(word, own))
    return best.sortedByDescending { it.second }.map { it.first }.distinctBy { it.lowercase() }
  }

  private fun bonus(word: String, own: Map<String, Int>) = (own[word] ?: 0).let { if (it == 0) 0.0 else 1.2 + 0.5 * ln(it.toDouble()) } + (learnt.times(word)).let { if (it < 2) 0.0 else 0.25 * ln(it.toDouble()) }

  /** What was meant, or null when nothing needs mending. */
  fun mended(before: String, typed: String, low: String = typed.lowercase()): String? {
    if (low.length > 20 || low.any { !(it in 'a'..'z' || it == '\'') }) return null
    if (learnt.times(typed) >= 3) return null
    fixed[low]?.let { return like(typed, it) }
    val at = lexicon.at(low)
    if (at >= 0 && known(low, typed)) {
      // Spelled rightly, but for the large letters that it always has: "i", "india".
      val word = lexicon.word(at)
      return if (word != low && !lexicon.weak(at) && typed == low && (lexicon.often(at) >= 38 || low.length > 3)) word else null
    }
    if (low.length < 2 || learnt.times(low) >= 2) return null
    // A name, or something in large letters: only a small slip is one.
    val most = when { low.length <= 2 -> 0.5; low.length == 3 -> 0.87; low.length <= 5 -> 1.15; low.length <= 8 -> 1.7; else -> 2.2 }
    val near = next[before.lowercase()] ?: emptyList()
    var best = -1
    var score = 0.0
    val row = Array(3) { DoubleArray(28) }
    for (i in 0 until lexicon.size) {
      if (lexicon.weak(i)) continue
      val key = lexicon.key(i)
      if (abs(key.length - low.length) > 2) continue
      val z = lexicon.often(i)
      if (z < (if (low.length <= 3) 36 else 25) || z < 42 && lexicon.word(i) != key) continue
      val cost = apart(low, key, most, row)
      if (cost > most) continue
      val now = z * 0.055 - cost * 3.0 + if (lexicon.word(i) in near) 0.8 else 0.0
      if (best < 0 || now > score) { best = i; score = now }
    }
    if (best >= 0) return like(typed, lexicon.word(best))
    // A space that was missed.
    if (low.length >= 5) {
      var parts: String? = null
      var good = 0
      for (cut in 1 until low.length) {
        if (cut == 1 && low[0] != 'i' && low[0] != 'a') continue
        val a = lexicon.at(low.substring(0, cut))
        val b = lexicon.at(low.substring(cut))
        if (a < 0 || b < 0 || lexicon.weak(a) || lexicon.weak(b)) continue
        val worse = min(lexicon.often(a), lexicon.often(b))
        if (worse > max(44, good)) { good = worse; parts = lexicon.word(a) + " " + lexicon.word(b) }
      }
      if (parts != null) return like(typed, parts)
    }
    return null
  }

  /** How far what was typed is from a word: a neighbour's key, a letter too much, one missed, two that changed places. */
  private fun apart(typed: String, word: String, most: Double, row: Array<DoubleArray>): Double {
    var two = row[0]
    var one = row[1]
    var now = row[2]
    val n = word.length
    if (n > 26) return 9.0
    for (j in 0..n) one[j] = if (j == 0) 0.0 else one[j - 1] + missed(word, j - 1)
    for (i in 1..typed.length) {
      val c = typed[i - 1]
      now[0] = one[0] + 1.0
      var least = now[0]
      for (j in 1..n) {
        val w = word[j - 1]
        var cost = one[j - 1] + if (c == w) 0.0 else (if (beside(c, w)) 0.62 else if (vowel(c) && vowel(w)) 0.8 else 1.15) + if (i == 1) 0.12 else 0.0
        // A letter too much: the one before twice, or a key beside it brushed.
        cost = min(cost, one[j] + if (i > 1 && (typed[i - 2] == c)) 0.45 else if (i > 1 && beside(typed[i - 2], c)) 0.7 else 0.95)
        cost = min(cost, now[j - 1] + missed(word, j - 1))
        if (i > 1 && j > 1 && c == word[j - 2] && typed[i - 2] == w) cost = min(cost, two[j - 2] + 0.6)
        now[j] = cost
        if (cost < least) least = cost
      }
      if (least > most) return 9.0
      val t = two; two = one; one = now; now = t
    }
    return one[n]
  }

  private fun missed(word: String, j: Int) = when {
    word[j] == '\'' -> 0.3
    j > 0 && word[j] == word[j - 1] -> 0.32
    else -> 0.8
  }

  private fun vowel(c: Char) = c in "aeiou"

  /** The grey words: how a sentence that begins like this one goes on, without what is written already. */
  fun phrase(line: String): String? {
    val said = line.trimStart()
    if (said.length < 3 || ' ' !in said) return null
    val from = max(said.lastIndexOf(". "), max(said.lastIndexOf("! "), max(said.lastIndexOf("? "), said.lastIndexOf('\n'))))
    val here = (if (from >= 0) said.substring(from + 1) else said).trimStart()
    if (here.length < 3 || ' ' !in here.trimEnd() && !here.endsWith(' ')) return null
    val hit = whole.firstOrNull { it.length > here.length + 1 && it.startsWith(here, ignoreCase = true) } ?: return null
    return hit.substring(here.length)
  }

  // Drawn words

  private var laidOut: Map<Char, FloatArray>? = null
  private var width = 1f

  /** Where the middle of each letter's key is, and how wide a key is. */
  fun keysAt(middles: Map<Char, FloatArray>, keyWidth: Float) {
    laidOut = middles
    width = keyWidth
  }

  private fun beside(a: Char, b: Char): Boolean {
    val r = near[a] ?: return false
    return b in r
  }

  /** The words a finger may have drawn ([x], [y]: its way, [n] places), the likeliest first. */
  fun drawn(before: String, x: FloatArray, y: FloatArray, n: Int): List<String> {
    val keys = laidOut ?: return emptyList()
    if (n < 2) return emptyList()
    val way = FloatArray(POINTS * 2)
    val length = even(x, y, n, way)
    if (length < width * 0.6f) return emptyList()
    val follow = next[before.lowercase()] ?: emptyList()
    val own = learnt.after(before)
    val firsts = keys.filter { hypot(it.value[0] - x[0], it.value[1] - y[0]) < width * 1.45f }.keys
    val lasts = keys.filter { hypot(it.value[0] - x[n - 1], it.value[1] - y[n - 1]) < width * 1.45f }.keys
    // Where the finger turned: a word has a letter there.
    val best = ArrayList<Pair<String, Float>>()
    val wx = FloatArray(32)
    val wy = FloatArray(32)
    val ideal = FloatArray(POINTS * 2)
    fun weigh(key: String, word: String, bonus: Float) {
      if (key.length < 2 || key[key.length - 1] !in lasts) return
      var m = 0
      var last = ' '
      var far = 0f
      for (c in key) {
        if (c == last || c == '\'') continue
        val at = keys[c] ?: return
        if (m > 0) far += hypot(at[0] - wx[m - 1], at[1] - wy[m - 1])
        if (m >= 30) return
        wx[m] = at[0]; wy[m] = at[1]; m++
        last = c
      }
      if (m < 2 || abs(far - length) > length * 0.32f + width * 1.6f) return
      even(wx, wy, m, ideal)
      var sum = 0f
      for (i in 0 until POINTS) {
        val d = hypot(way[i * 2] - ideal[i * 2], way[i * 2 + 1] - ideal[i * 2 + 1]) / width
        sum += d * if (i == 0 || i == POINTS - 1) 2.4f else 1f
      }
      val off = sum / (POINTS + 2.8f) + abs(far - length) / max(far, length) * 0.7f
      // Every letter of the word has to be passed.
      var miss = 0f
      for (k in 0 until m) {
        var least = Float.MAX_VALUE
        for (i in 0 until POINTS) least = min(least, hypot(way[i * 2] - wx[k], way[i * 2 + 1] - wy[k]))
        miss += max(0f, least / width - 0.45f)
      }
      val score = bonus - off * 5.2f - miss / m * 5.5f
      if (best.size < 5) best += word to score
      else {
        val worst = best.indices.minByOrNull { best[it].second }!!
        if (best[worst].second < score) best[worst] = word to score
      }
    }
    for (c in firsts) {
      var i = lexicon.from(c.toString())
      while (i < lexicon.size) {
        val key = lexicon.key(i)
        if (key[0] != c) break
        val z = lexicon.often(i)
        if (z >= 20 && (!lexicon.weak(i) || z >= 36)) {
          val word = lexicon.word(i)
          weigh(key, word, z * 0.055f + (if (word in follow) 0.7f else 0f) + (if (own.isEmpty()) 0.0 else bonus(word, own)).toFloat())
        }
        i++
      }
      for ((word, times) in learnt.starting(c.toString())) if (lexicon.at(word.lowercase()) < 0) weigh(word.lowercase(), word, 2.4f + 0.3f * ln(times.toFloat()))
    }
    return best.sortedByDescending { it.second }.map { it.first }.distinctBy { it.lowercase() }
  }

  /** The way in [POINTS] places, each as far from the last one. Returns how long it is. */
  private fun even(x: FloatArray, y: FloatArray, n: Int, to: FloatArray): Float {
    var length = 0f
    for (i in 1 until n) length += hypot(x[i] - x[i - 1], y[i] - y[i - 1])
    val step = length / (POINTS - 1)
    to[0] = x[0]; to[1] = y[0]
    var k = 1
    var gone = 0f
    var i = 1
    while (i < n && k < POINTS) {
      val d = hypot(x[i] - x[i - 1], y[i] - y[i - 1])
      while (k < POINTS && gone + d >= step * k && d > 0f) {
        val t = (step * k - gone) / d
        to[k * 2] = x[i - 1] + (x[i] - x[i - 1]) * t
        to[k * 2 + 1] = y[i - 1] + (y[i] - y[i - 1]) * t
        k++
      }
      gone += d
      i++
    }
    while (k < POINTS) { to[k * 2] = x[n - 1]; to[k * 2 + 1] = y[n - 1]; k++ }
    return length
  }

  companion object {
    private const val POINTS = 28
    /** The keys that touch each other. */
    private val near: Map<Char, String> = listOf(
      "q" to "wa", "w" to "qeas", "e" to "wrsd", "r" to "etdf", "t" to "ryfg", "y" to "tugh", "u" to "yihj", "i" to "uojk", "o" to "ipkl", "p" to "ol",
      "a" to "qwsz", "s" to "awedzx", "d" to "serfxc", "f" to "drtgcv", "g" to "ftyhvb", "h" to "gyujbn", "j" to "huiknm", "k" to "jiolm", "l" to "kop",
      "z" to "asx", "x" to "zsdc", "c" to "xdfv", "v" to "cfgb", "b" to "vghn", "n" to "bhjm", "m" to "njk",
    ).associate { it.first[0] to it.second }
  }
}
