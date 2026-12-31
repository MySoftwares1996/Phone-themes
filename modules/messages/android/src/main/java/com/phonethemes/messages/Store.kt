package com.phonethemes.messages

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.provider.ContactsContract
import android.provider.Telephony
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/** A person in the phone's contacts. */
class Person(val name: String, val number: String, val photo: String?, val star: Boolean, val key: String?)

/**
 * The phone's own store of messages, which every message app shares: nothing is copied out of it, so all old ones are here at
 * once, and all of them stay if another app is chosen again.
 */
object Store {
  private const val TAG = "PhoneThemes"
  val SMS: Uri = Telephony.Sms.CONTENT_URI
  val MMS: Uri = Telephony.Mms.CONTENT_URI
  private val THREADS = Uri.parse("content://mms-sms/conversations?simple=true")
  private val PEOPLE = Uri.parse("content://mms-sms/canonical-addresses")
  private val PART = Uri.parse("content://mms/part")

  fun <T> Context.rows(uri: Uri, columns: Array<String>?, where: String? = null, args: Array<String>? = null, sort: String? = null, most: Int = Int.MAX_VALUE, read: (Cursor) -> T): List<T> {
    val out = ArrayList<T>()
    contentResolver.query(uri, columns, where, args, sort)?.use { c -> while (out.size < most && c.moveToNext()) out += read(c) }
    return out
  }
  private fun Cursor.text(name: String): String = getColumnIndex(name).let { if (it < 0 || isNull(it)) "" else getString(it) ?: "" }
  private fun Cursor.long(name: String): Long = getColumnIndex(name).let { if (it < 0 || isNull(it)) 0 else runCatching { getLong(it) }.getOrDefault(0) }
  private fun Cursor.int(name: String): Int = long(name).toInt()

  // People

  /** A number is the same with or without its country: its last ten digits. */
  fun key(number: String): String = number.filter(Char::isDigit).let { if (it.length >= 7) it.takeLast(10) else number.trim().lowercase() }

  @Volatile private var people: Map<String, Person>? = null
  fun forgetPeople() { people = null }

  fun people(context: Context): Map<String, Person> = people ?: runCatching {
    val phone = ContactsContract.CommonDataKinds.Phone.CONTENT_URI
    val out = LinkedHashMap<String, Person>()
    context.rows(phone, arrayOf("data1", "display_name", "photo_thumb_uri", "starred", "lookup"), sort = "display_name COLLATE NOCASE") {
      val number = it.text("data1")
      if (number.isNotEmpty()) out.putIfAbsent(key(number), Person(it.text("display_name"), number, it.text("photo_thumb_uri").ifEmpty { null }, it.int("starred") == 1, it.text("lookup").ifEmpty { null }))
    }
    out as Map<String, Person>
  }.onFailure { Log.w(TAG, "Messages: no contacts: ${it.javaClass.simpleName}") }.getOrNull()?.also { people = it } ?: emptyMap()

  fun person(context: Context, number: String): Person? = people(context)[key(number)]

  // Chats

  private fun addresses(context: Context): Map<Long, String> = HashMap<Long, String>().also { m -> context.rows(PEOPLE, null) { m[it.long("_id")] = it.text("address") } }

  private fun one(context: Context, id: Long, at: Long, last: String, picture: Boolean, unread: Int, numbers: List<String>): JSONObject {
    val who = JSONArray()
    for (n in numbers) {
      val p = person(context, n)
      who.put(JSONObject().put("number", n).put("name", p?.name ?: JSONObject.NULL).put("photo", p?.photo ?: JSONObject.NULL).put("star", p?.star == true))
    }
    return JSONObject().put("id", id).put("at", at).put("last", last).put("picture", picture).put("unread", unread).put("who", who)
  }

  fun chats(context: Context): JSONArray {
    val unread = HashMap<Long, Int>()
    for (uri in listOf(SMS, MMS)) runCatching { context.rows(uri, arrayOf("thread_id"), if (uri == SMS) "read = 0 AND type = 1" else "read = 0 AND msg_box = 1") { it.long("thread_id") }.forEach { unread[it] = (unread[it] ?: 0) + 1 } }
    val out = JSONArray()
    val simple = runCatching {
      val names = addresses(context)
      context.rows(THREADS, null, sort = "date DESC") { c ->
        val id = c.long("_id")
        val numbers = c.text("recipient_ids").split(' ').mapNotNull { it.toLongOrNull()?.let(names::get) }.filter { it.isNotEmpty() }
        // An empty one is left behind by Android when all in it was deleted.
        if (numbers.isEmpty() || c.long("date") == 0L || c.getColumnIndex("message_count") >= 0 && c.int("message_count") == 0 && c.text("snippet").isEmpty()) return@rows
        val snippet = c.text("snippet").let { if (c.int("snippet_cs") == 106) String(it.toByteArray(Charsets.ISO_8859_1)) else it }
        out.put(one(context, id, c.long("date"), snippet, c.int("has_attachment") == 1, unread[id] ?: 0, numbers))
      }
    }
    if (simple.isSuccess) return out
    // A maker's store without that list: put together out of the messages themselves.
    Log.w(TAG, "Messages: no list of chats: ${simple.exceptionOrNull()?.javaClass?.simpleName}")
    val seen = HashSet<Long>()
    context.rows(SMS, arrayOf("thread_id", "address", "date", "body"), sort = "date DESC") { c ->
      val id = c.long("thread_id")
      if (seen.add(id)) out.put(one(context, id, c.long("date"), c.text("body"), false, unread[id] ?: 0, listOf(c.text("address"))))
    }
    return out
  }

  fun numbers(context: Context, thread: Long): List<String> = runCatching {
    val names = addresses(context)
    context.rows(THREADS, null, "_id = ?", arrayOf("$thread")) { it.text("recipient_ids") }.firstOrNull()?.split(' ')?.mapNotNull { it.toLongOrNull()?.let(names::get) }
  }.getOrNull()?.takeIf { it.isNotEmpty() } ?: runCatching { context.rows(SMS, arrayOf("address"), "thread_id = ?", arrayOf("$thread"), most = 1) { it.text("address") } }.getOrDefault(emptyList())

  fun threadOf(context: Context, numbers: List<String>): Long = Telephony.Threads.getOrCreateThreadId(context, numbers.toSet())

  // Messages

  private fun sms(c: Cursor): JSONObject {
    val body = c.text("body")
    val type = c.int("type")
    val status = c.int("status")
    return JSONObject().put("id", "s${c.long("_id")}").put("thread", c.long("thread_id")).put("at", c.long("date")).put("text", body).put("mine", type != 1)
      .put("from", c.text("address")).put("sub", c.int("sub_id"))
      .put("state", when (type) { 1 -> "in"; 2 -> if (status == 0) "delivered" else "sent"; 5 -> "failed"; 3 -> "draft"; else -> "sending" })
      .put("code", if (type == 1) Codes.find(body) ?: JSONObject.NULL else JSONObject.NULL)
  }

  private fun mms(context: Context, c: Cursor): JSONObject {
    val id = c.long("_id")
    val box = c.int("msg_box")
    val text = StringBuilder()
    val files = JSONArray()
    runCatching {
      context.rows(PART, arrayOf("_id", "ct", "text", "name"), "mid = ?", arrayOf("$id")) {
        val type = it.text("ct")
        when {
          type == "text/plain" -> { if (text.isNotEmpty()) text.append('\n'); text.append(it.text("text")) }
          type != "application/smil" -> files.put(JSONObject().put("uri", "content://mms/part/${it.long("_id")}").put("type", type).put("name", it.text("name")))
        }
      }
    }
    val from = runCatching { context.rows(Uri.parse("content://mms/$id/addr"), arrayOf("address"), "type = 137", null) { it.text("address") }.firstOrNull() }.getOrNull() ?: ""
    val waits = c.int("m_type") == Pdu.ANNOUNCED
    return JSONObject().put("id", "m$id").put("thread", c.long("thread_id")).put("at", c.long("date") * 1000).put("text", text.toString()).put("mine", box != 1)
      .put("subject", c.text("sub").let { runCatching { String(it.toByteArray(Charsets.ISO_8859_1)) }.getOrDefault(it) }).put("files", files).put("from", from).put("sub", c.int("sub_id"))
      .put("state", if (waits) "waits" else when (box) { 1 -> "in"; 2 -> "sent"; 5 -> "failed"; 3 -> "draft"; else -> "sending" }).put("code", JSONObject.NULL)
  }

  /** The [most] messages before [before] (ms), the newest first. */
  fun messages(context: Context, thread: Long, before: Long, most: Int): JSONArray {
    val all = ArrayList<JSONObject>()
    all += context.rows(SMS, null, "thread_id = ? AND date < ?", arrayOf("$thread", "$before"), "date DESC", most, ::sms)
    runCatching { all += context.rows(MMS, null, "thread_id = ? AND date < ?", arrayOf("$thread", "${before / 1000 + 1}"), "date DESC", most) { mms(context, it) }.filter { it.getLong("at") < before } }
    return JSONArray(all.filter { it.optString("state") != "draft" }.sortedByDescending { it.getLong("at") }.take(most))
  }

  fun search(context: Context, words: String): JSONArray {
    val like = "%" + words.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    return JSONArray(context.rows(SMS, null, "body LIKE ? ESCAPE '\\'", arrayOf(like), "date DESC", 60, ::sms))
  }

  fun body(context: Context, id: String): String = if (id[0] == 's') context.rows(SMS, arrayOf("body"), "_id = ?", arrayOf(id.drop(1))) { it.text("body") }.firstOrNull() ?: "" else ""

  fun uriOf(id: String): Uri = ContentUris.withAppendedId(if (id[0] == 'm') MMS else SMS, id.drop(1).toLong())

  fun read(context: Context, thread: Long) {
    val values = ContentValues().apply { put("read", 1); put("seen", 1) }
    for (uri in listOf(SMS, MMS)) runCatching { context.contentResolver.update(uri, values, "thread_id = ? AND (read = 0 OR seen = 0)", arrayOf("$thread")) }
  }

  fun delete(context: Context, ids: List<String>) = ids.sumOf { id -> runCatching { context.contentResolver.delete(uriOf(id), null, null) }.getOrDefault(0) }
  fun deleteChat(context: Context, thread: Long): Int = context.contentResolver.delete(ContentUris.withAppendedId(Uri.parse("content://mms-sms/conversations"), thread), null, null)

  // What comes in and goes out

  fun came(context: Context, from: String, body: String, sent: Long, sub: Int): Uri? = context.contentResolver.insert(Telephony.Sms.Inbox.CONTENT_URI, ContentValues().apply {
    put("address", from); put("body", body); put("date", System.currentTimeMillis()); put("date_sent", sent); put("read", 0); put("seen", 0); put("sub_id", sub)
    put("thread_id", threadOf(context, listOf(from)))
  })

  fun goes(context: Context, to: String, body: String, sub: Int, thread: Long): Uri? = context.contentResolver.insert(SMS, ContentValues().apply {
    put("address", to); put("body", body); put("date", System.currentTimeMillis()); put("read", 1); put("seen", 1); put("sub_id", sub); put("type", Telephony.Sms.MESSAGE_TYPE_OUTBOX)
    put("status", -1); put("thread_id", thread)
  })

  fun mark(context: Context, uri: Uri, vararg values: Pair<String, Int>) = runCatching { context.contentResolver.update(uri, ContentValues().apply { for ((k, v) in values) put(k, v) }, null, null) }.getOrDefault(0)

  /** A picture message goes into the store: its row, who it is from and to, and each of its parts. */
  fun keep(context: Context, m: Mms, box: Int, thread: Long, sub: Int, date: Long): Uri? {
    val uri = context.contentResolver.insert(Uri.parse(if (box == 1) "content://mms/inbox" else "content://mms/outbox"), ContentValues().apply {
      put("date", date / 1000); put("msg_box", box); put("read", if (box == 1) 0 else 1); put("seen", if (box == 1) 0 else 1); put("m_type", m.kind); put("v", 18); put("sub_id", sub); put("thread_id", thread)
      if (m.date > 0) put("date_sent", m.date)
      if (m.subject.isNotEmpty()) { put("sub", String(m.subject.toByteArray(), Charsets.ISO_8859_1)); put("sub_cs", 106) }
      if (m.transaction.isNotEmpty()) put("tr_id", m.transaction)
      if (m.location.isNotEmpty()) put("ct_l", m.location)
      if (m.messageId.isNotEmpty()) put("m_id", m.messageId)
      put("m_size", if (m.size > 0) m.size else m.parts.sumOf { it.data.size.toLong() })
      put("ct_t", "application/vnd.wap.multipart.related"); put("m_cls", "personal")
      put("text_only", if (m.parts.all { it.type.startsWith("text/") || it.type == "application/smil" }) 1 else 0)
    }) ?: return null
    val id = ContentUris.parseId(uri)
    fun address(number: String, type: Int) = runCatching { context.contentResolver.insert(Uri.parse("content://mms/$id/addr"), ContentValues().apply { put("address", number); put("type", type); put("charset", 106) }) }
    if (m.from.isNotEmpty()) address(m.from, 137)
    m.to.forEach { address(it, 151) }
    m.cc.forEach { address(it, 130) }
    m.parts.forEachIndexed { i, p ->
      runCatching {
        val words = p.type.startsWith("text/") || p.type == "application/smil"
        val part = context.contentResolver.insert(Uri.parse("content://mms/$id/part"), ContentValues().apply {
          put("ct", p.type); put("seq", if (p.type == "application/smil") -1 else i); put("name", p.name); put("cl", p.name); put("cid", "<${p.id.ifEmpty { "part$i" }}>")
          if (words) { put("chset", 106); put("text", p.text) }
        })
        if (!words && part != null) context.contentResolver.openOutputStream(part)!!.use { it.write(p.data) }
      }.onFailure { Log.w(TAG, "Messages: a part was not kept: ${it.javaClass.simpleName}") }
    }
    return uri
  }

  /** An announced picture message: known already when the phone company says so twice. */
  fun announced(context: Context, transaction: String): Boolean = runCatching { context.rows(MMS, arrayOf("_id"), "tr_id = ? AND m_type IN (130, 132)", arrayOf(transaction), most = 1) { 1 }.isNotEmpty() }.getOrDefault(false)

  class Waiting(val location: String, val transaction: String, val sub: Int)
  fun waiting(context: Context, uri: Uri): Waiting? = context.rows(uri, arrayOf("ct_l", "tr_id", "sub_id")) { Waiting(it.text("ct_l"), it.text("tr_id"), it.int("sub_id")) }.firstOrNull()

  /** Codes older than a day go, where the person wants that. */
  fun dropCodes(context: Context) {
    if (!Saved.flag(context, "dropCodes", false)) return
    runCatching {
      val now = System.currentTimeMillis()
      val old = context.rows(SMS, arrayOf("_id", "body"), "type = 1 AND date < ? AND date > ?", arrayOf("${now - DAY}", "${now - 30 * DAY}")) { it.long("_id") to it.text("body") }
      delete(context, old.filter { Codes.find(it.second) != null }.map { "s${it.first}" })
    }
  }
  private const val DAY = 86_400_000L
}

/** What this app keeps of its own about messages: hearts, quiet chats, those that go out later. */
object Saved {
  fun of(context: Context) = context.getSharedPreferences("messages", Context.MODE_PRIVATE)!!
  fun flag(context: Context, key: String, usual: Boolean) = when (of(context).getString(key, null)) { "true" -> true; "false" -> false; else -> usual }
  fun quiet(context: Context, thread: Long) = runCatching { JSONArray(of(context).getString("quiet", "[]")).let { a -> (0 until a.length()).any { a.getLong(it) == thread } } }.getOrDefault(false)
}
