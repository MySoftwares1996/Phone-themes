package com.phonethemes.keys

/** One language's words, in the order of their letters. A line: the word, a tab, how often it is used (0..80), "?" for one that is in no dictionary. */
class Lexicon(lines: Sequence<String>) {
  private val keys: Array<String>
  private val shown: Array<String?>
  private val often: ByteArray
  private val weak: BooleanArray
  val size get() = keys.size

  init {
    val k = ArrayList<String>(80_000)
    val s = ArrayList<String?>(80_000)
    val z = ArrayList<Byte>(80_000)
    val w = ArrayList<Boolean>(80_000)
    for (line in lines) {
      val tab = line.indexOf('\t')
      if (tab < 1) continue
      val word = line.substring(0, tab)
      val low = word.lowercase()
      k += low
      s += if (low == word) null else word
      w += line.endsWith('?')
      z += line.substring(tab + 1).removeSuffix("?").toInt().toByte()
    }
    keys = k.toTypedArray()
    shown = s.toTypedArray()
    often = ByteArray(z.size) { z[it] }
    weak = BooleanArray(w.size) { w[it] }
  }

  /** Where the first word stands that does not come before [text]. */
  fun from(text: String): Int {
    var low = 0
    var high = keys.size
    while (low < high) {
      val mid = (low + high) ushr 1
      if (keys[mid] < text) low = mid + 1 else high = mid
    }
    return low
  }

  fun at(word: String): Int = from(word).let { if (it < keys.size && keys[it] == word) it else -1 }
  fun key(i: Int) = keys[i]
  fun word(i: Int) = shown[i] ?: keys[i]
  fun often(i: Int) = often[i].toInt()
  fun weak(i: Int) = weak[i]
}

/** What the person writes, kept on the phone alone: words, and which word came after which. */
class Learnt(saved: String = "") {
  private val words = HashMap<String, Int>()
  private val pairs = HashMap<String, HashMap<String, Int>>()
  var changed = false
    private set

  init {
    for (line in saved.lineSequence()) {
      val part = line.split('\t')
      if (part.size == 2) part[1].toIntOrNull()?.let { words[part[0]] = it }
      if (part.size == 3) part[2].toIntOrNull()?.let { pairs.getOrPut(part[0]) { HashMap() }[part[1]] = it }
    }
  }

  @Synchronized fun save(): String {
    changed = false
    return buildString {
      for ((w, n) in words) append(w).append('\t').append(n).append('\n')
      for ((a, after) in pairs) for ((b, n) in after) append(a).append('\t').append(b).append('\t').append(n).append('\n')
    }
  }

  /** [word] as it was written; [before]: the word in front of it, "" at the start. */
  @Synchronized fun learn(before: String, word: String, by: Int = 1) {
    if (word.isEmpty() || word.length > 24 || word.any { it.isDigit() || it == '\t' || it == '\n' || it == '@' || it == '/' }) return
    words[word] = (words[word] ?: 0) + by
    val after = pairs.getOrPut(before.lowercase()) { HashMap() }
    after[word] = (after[word] ?: 0) + 1
    changed = true
    if (words.size > MOST) thin(words)
    if (pairs.size > MOST) { pairs.entries.filter { e -> e.value.values.sum() < 2 }.map { it.key }.forEach(pairs::remove); if (pairs.size > MOST) pairs.clear() }
    if (after.size > 40) thin(after)
  }

  private fun thin(of: HashMap<String, Int>) {
    val keep = of.entries.sortedByDescending { it.value }.take(of.size / 2).associate { it.key to maxOf(1, it.value / 2) }
    of.clear()
    of.putAll(keep)
  }

  @Synchronized fun forget(word: String) {
    words.keys.filter { it.equals(word, true) }.forEach(words::remove)
    for (after in pairs.values) after.keys.filter { it.equals(word, true) }.forEach(after::remove)
    changed = true
  }

  /** How often it was written, in any letters. */
  @Synchronized fun times(word: String) = words[word] ?: words[word.lowercase()] ?: 0
  @Synchronized fun after(before: String): Map<String, Int> = pairs[before.lowercase()]?.let { HashMap(it) } ?: emptyMap()
  @Synchronized fun starting(low: String): List<Pair<String, Int>> = words.entries.filter { it.value > 1 && it.key.length > low.length && it.key.lowercase().startsWith(low) }.map { it.key to it.value }

  private companion object { const val MOST = 4000 }
}
