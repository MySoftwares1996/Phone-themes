package com.phonethemes.messages

import java.io.ByteArrayOutputStream
import java.nio.charset.Charset

/** One part of a picture message: words, a picture, a sound. */
class Part(val type: String, val data: ByteArray, val name: String = "", val charset: Int = 0, val id: String = "") {
  val text: String get() = String(data, Pdu.charset(charset))
}

/** What came or goes: only the fields that this app has use for. */
class Mms(
  val kind: Int,
  val transaction: String = "",
  val from: String = "",
  val to: List<String> = emptyList(),
  val cc: List<String> = emptyList(),
  val subject: String = "",
  /** Seconds. */
  val date: Long = 0,
  val messageId: String = "",
  /** Where a message that was only announced can be fetched. */
  val location: String = "",
  val size: Long = 0,
  /** 0: none; 128: all is well. */
  val status: Int = 0,
  val parts: List<Part> = emptyList(),
)

/**
 * The form in which picture messages travel (WAP-209 and WAP-230, "PDU"): read and written here without Android, so that it can
 * be tried anywhere. Any value begins with a byte that says how long it is, so that what is not known can be stepped over.
 */
object Pdu {
  const val SEND = 128
  const val SENT = 129
  const val ANNOUNCED = 130
  const val ANSWER = 131
  const val FETCHED = 132
  const val OK = 128

  private const val UTF8 = 106
  private val TYPES = mapOf(0x02 to "text/html", 0x03 to "text/plain", 0x06 to "text/x-vcalendar", 0x07 to "text/x-vcard", 0x1D to "image/gif", 0x1E to "image/jpeg", 0x1F to "image/tiff", 0x20 to "image/png", 0x21 to "image/vnd.wap.wbmp",
    0x22 to "application/vnd.wap.multipart.*", 0x23 to MIXED, 0x24 to "application/vnd.wap.multipart.form-data", 0x26 to ALTERNATIVE, 0x33 to RELATED)
  private const val MIXED = "application/vnd.wap.multipart.mixed"
  private const val ALTERNATIVE = "application/vnd.wap.multipart.alternative"
  private const val RELATED = "application/vnd.wap.multipart.related"

  fun charset(number: Int): Charset = when (number) { 3 -> Charsets.US_ASCII; 4 -> Charsets.ISO_8859_1; 1000 -> Charsets.UTF_16; 1013 -> Charsets.UTF_16BE; 1014 -> Charsets.UTF_16LE; else -> Charsets.UTF_8 }

  // Reading

  private class Value(val number: Long?, val bytes: ByteArray?, val text: String?)

  private class Reader(val b: ByteArray, var at: Int = 0, val end: Int = b.size) {
    val more get() = at < end
    fun peek() = b[at].toInt() and 0xFF
    fun byte(): Int { if (at >= end) throw IllegalArgumentException("cut off"); return b[at++].toInt() and 0xFF }
    fun uint(): Int { var n = 0; while (true) { val c = byte(); n = n shl 7 or (c and 0x7F); if (c < 0x80) return n } }
    fun raw(n: Int): ByteArray { if (n < 0 || at + n > end) throw IllegalArgumentException("cut off"); return b.copyOfRange(at, at + n).also { at += n } }
    fun upToZero(): ByteArray { val from = at; while (at < end && b[at] != 0.toByte()) at++; return b.copyOfRange(from, at).also { if (at < end) at++ } }
    /** Words up to a zero, without the mark before them. */
    fun text(charset: Charset = Charsets.UTF_8): String { if (more && (peek() == 0x7F || peek() == 0x22)) at++; return String(upToZero(), charset) }
    /** How long the next value is. */
    fun length(): Int { val n = byte(); return if (n == 31) uint() else n }
    fun value(): Value {
      val c = peek()
      return when {
        c >= 0x80 -> Value((byte() and 0x7F).toLong(), null, null)
        c >= 32 -> Value(null, null, text())
        else -> Value(null, raw(length()), null)
      }
    }
  }

  private fun number(v: Value): Long = v.number ?: v.bytes?.fold(0L) { n, c -> n shl 8 or (c.toLong() and 0xFF) } ?: 0

  /** Words with the name of their letters before them, or without it. */
  private fun words(r: Reader): String {
    if (r.peek() > 31) return r.text()
    val part = Reader(r.raw(r.length()))
    return inside(part)
  }
  private fun inside(r: Reader): String {
    if (!r.more) return ""
    val set = number(r.value()).toInt()
    if (r.more && (r.peek() == 0x7F || r.peek() == 0x22)) r.at++
    var bytes = r.raw(r.end - r.at)
    // The zero at the end; two of them for letters of two bytes.
    val wide = set in 1000..1014
    if (!wide) bytes = bytes.copyOf(bytes.indexOf(0).let { if (it < 0) bytes.size else it }) else while (bytes.size > 1 && bytes[bytes.size - 1] == 0.toByte() && bytes[bytes.size - 2] == 0.toByte()) bytes = bytes.copyOf(bytes.size - 2)
    return String(bytes, charset(set))
  }

  /** "+919876543210/TYPE=PLMN" → "+919876543210". */
  private fun address(text: String) = text.substringBefore("/TYPE=").trim()

  private class Type(val name: String, val charset: Int, val file: String)

  private fun type(r: Reader): Type {
    if (r.peek() >= 0x80) return Type(TYPES[r.byte() and 0x7F] ?: "application/octet-stream", 0, "")
    if (r.peek() > 31) return Type(r.text().lowercase(), 0, "")
    val p = Reader(r.raw(r.length()))
    val name = if (p.peek() >= 0x80) TYPES[p.byte() and 0x7F] ?: "application/octet-stream" else p.text().lowercase()
    var set = 0
    var file = ""
    runCatching {
      while (p.more) {
        val key = if (p.peek() >= 0x80) (p.byte() and 0x7F).toString() else p.text().lowercase()
        when (key) {
          "1", "charset" -> set = p.value().let { it.number?.toInt() ?: it.bytes?.let { _ -> number(it).toInt() } ?: named(it.text ?: "") }
          "5", "6", "23", "24", "name", "filename" -> file = words(p)
          else -> p.value()
        }
      }
    }
    return Type(name.substringBefore(';').trim(), set, file)
  }
  private fun named(text: String) = when (text.lowercase()) { "us-ascii" -> 3; "iso-8859-1" -> 4; "utf-16" -> 1000; else -> UTF8 }

  /** Null for what is no picture message at all. */
  fun read(bytes: ByteArray): Mms? = runCatching { parse(bytes) }.getOrNull()

  private fun parse(bytes: ByteArray): Mms? {
    val r = Reader(bytes)
    var kind = 0
    var transaction = ""; var from = ""; var subject = ""; var id = ""; var location = ""
    var date = 0L; var size = 0L; var status = 0
    val to = ArrayList<String>(); val cc = ArrayList<String>()
    var parts = emptyList<Part>()
    while (r.more) {
      val c = r.peek()
      // A field with a name in words.
      if (c < 0x80) { if (c < 32) break; r.text(); r.value(); continue }
      when (r.byte() and 0x7F) {
        0x0C -> kind = r.byte()
        0x18 -> transaction = r.text()
        0x0B -> id = r.text()
        0x03 -> location = r.text()
        0x05 -> date = number(r.value())
        0x0E -> size = number(r.value())
        0x16 -> subject = words(r)
        0x17 -> to += address(words(r))
        0x02 -> cc += address(words(r))
        0x12, 0x19 -> status = r.byte()
        0x09 -> { val f = Reader(r.raw(r.length())); if (f.byte() == 0x80) from = address(words(f)) }
        0x04 -> { val t = type(r); parts = if (t.name.startsWith("application/vnd.wap.multipart")) parts(r) else listOf(Part(t.name, r.raw(r.end - r.at), t.file, t.charset)) }
        else -> r.value()
      }
    }
    if (kind == 0) return null
    return Mms(kind, transaction, from, to, cc, subject, date, id, location, size, status, parts)
  }

  private fun parts(r: Reader): List<Part> {
    val out = ArrayList<Part>()
    repeat(r.uint()) {
      if (!r.more) return out
      val heads = r.uint()
      val long = r.uint()
      val h = Reader(r.b, r.at, minOf(r.at + heads, r.end))
      val t = type(h)
      var id = ""
      var name = t.file
      runCatching {
        while (h.more) {
          val key = if (h.peek() >= 0x80) (h.byte() and 0x7F) else { h.text().lowercase().let { if (it == "content-id") 0x40 else if (it == "content-location") 0x0E else -1 } }
          when (key) {
            0x40 -> id = h.text().trim('<', '>')
            0x0E -> { val l = h.text(); if (name.isEmpty()) name = l }
            else -> h.value()
          }
        }
      }
      r.raw(heads)
      val data = r.raw(minOf(long, r.end - r.at))
      // Several forms of the same words: the plain ones.
      if (t.name.startsWith("application/vnd.wap.multipart")) runCatching { out += parts(Reader(data)).let { inner -> if (t.name == ALTERNATIVE) inner.take(1) else inner } }
      else out += Part(t.name, data, name, t.charset, id)
    }
    return out
  }

  // Writing

  private class Writer {
    val out = ByteArrayOutputStream()
    fun byte(vararg b: Int) = b.forEach(out::write)
    fun text(t: String) { val b = t.toByteArray(); if (b.isNotEmpty() && b[0] < 0) byte(0x7F); out.write(b); byte(0) }
    fun uint(n: Int) { var shift = 28; while (shift > 0 && n ushr shift == 0) shift -= 7; while (shift > 0) { byte(n ushr shift and 0x7F or 0x80); shift -= 7 }; byte(n and 0x7F) }
    fun block(b: ByteArray) { if (b.size < 31) byte(b.size) else { byte(31); uint(b.size) }; out.write(b) }
    fun long(n: Long) { var b = byteArrayOf(); var m = n; do { b = byteArrayOf(m.toByte()) + b; m = m ushr 8 } while (m > 0); byte(b.size); out.write(b) }
    fun words(t: String) { val w = Writer(); w.byte(UTF8 or 0x80); w.text(t); block(w.out.toByteArray()) }
  }

  private fun to(number: String) = if ('@' in number) number else "${number.filter { it.isDigit() || it == '+' || it == '*' || it == '#' }}/TYPE=PLMN"

  /** A message that goes out. The layout (which picture stands over which words) is made here. */
  fun send(transaction: String, to: List<String>, subject: String, parts: List<Part>, date: Long): ByteArray {
    val w = Writer()
    w.byte(0x8C, SEND)
    w.byte(0x98); w.text(transaction)
    w.byte(0x8D, 0x92)
    w.byte(0x85); w.long(date)
    // The phone company puts the sender's own number in.
    w.byte(0x89, 1, 0x81)
    for (n in to) { w.byte(0x97); w.text(to(n)) }
    if (subject.isNotEmpty()) { w.byte(0x96); w.words(subject) }
    w.byte(0x8A, 0x80)
    // Kept for a week.
    w.byte(0x88, 5, 0x81, 3, 0x09, 0x3A, 0x80)
    w.byte(0x8F, 0x81)
    w.byte(0x86, 0x81)
    w.byte(0x90, 0x81)
    val head = Writer()
    head.byte(0x33 or 0x80, 0x8A); head.text("<smil>"); head.byte(0x89); head.text("application/smil")
    w.byte(0x84); w.block(head.out.toByteArray())
    val named = parts.mapIndexed { i, p -> Part(p.type, p.data, p.name.ifEmpty { "part$i" + when { p.type.startsWith("text/") -> ".txt"; p.type == "image/png" -> ".png"; p.type == "image/gif" -> ".gif"; else -> ".jpg" } }, p.charset, "part$i") }
    val all = listOf(Part("application/smil", smil(named).toByteArray(), "smil.xml", UTF8, "smil")) + named
    w.uint(all.size)
    for (p in all) {
      val h = Writer()
      val t = Writer()
      val known = TYPES.entries.firstOrNull { it.value == p.type }?.key
      if (known != null) t.byte(known or 0x80) else t.text(p.type)
      t.byte(0x85); t.text(p.name)
      if (p.charset != 0) t.byte(0x81, p.charset or 0x80)
      h.block(t.out.toByteArray())
      h.byte(0xC0, 0x22); h.text("<${p.id}>")
      h.byte(0x8E); h.text(p.name)
      val hb = h.out.toByteArray()
      w.uint(hb.size); w.uint(p.data.size)
      w.out.write(hb); w.out.write(p.data)
    }
    return w.out.toByteArray()
  }

  private fun smil(parts: List<Part>) = buildString {
    append("<smil><head><layout><root-layout/><region id=\"Image\" fit=\"meet\" top=\"0\" left=\"0\" height=\"80%\" width=\"100%\"/><region id=\"Text\" top=\"80%\" left=\"0\" height=\"20%\" width=\"100%\"/></layout></head><body><par dur=\"5000ms\">")
    for (p in parts) append(if (p.type.startsWith("text/")) "<text src=\"${p.name}\" region=\"Text\"/>" else if (p.type.startsWith("audio/")) "<audio src=\"${p.name}\"/>" else if (p.type.startsWith("video/")) "<video src=\"${p.name}\" region=\"Image\"/>" else "<img src=\"${p.name}\" region=\"Image\"/>")
    append("</par></body></smil>")
  }

  /** "It has come": without that the phone company announces the message again and again. */
  fun answer(transaction: String): ByteArray {
    val w = Writer()
    w.byte(0x8C, ANSWER, 0x98); w.text(transaction)
    w.byte(0x8D, 0x92, 0x95, 0x81)
    return w.out.toByteArray()
  }
}
