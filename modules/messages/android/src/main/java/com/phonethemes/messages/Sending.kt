package com.phonethemes.messages

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import android.util.Log
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID

/** Sends words and pictures, at once or later. */
object Sending {
  private const val TAG = "PhoneThemes"
  const val SENT = "com.phonethemes.messages.SENT"
  const val DELIVERED = "com.phonethemes.messages.DELIVERED"
  const val MMS_SENT = "com.phonethemes.messages.MMS_SENT"
  const val MMS_CAME = "com.phonethemes.messages.MMS_CAME"
  const val DUE = "com.phonethemes.messages.DUE"

  fun usualSim(): Int = SubscriptionManager.getDefaultSmsSubscriptionId().let { if (it >= 0) it else SubscriptionManager.getDefaultSubscriptionId() }

  private fun manager(context: Context, sub: Int): SmsManager {
    @Suppress("DEPRECATION")
    if (Build.VERSION.SDK_INT < 31) return if (sub >= 0) SmsManager.getSmsManagerForSubscriptionId(sub) else SmsManager.getDefault()
    return context.getSystemService(SmsManager::class.java).let { if (sub >= 0) it.createForSubscriptionId(sub) else it }
  }

  private fun told(context: Context, action: String, data: Uri, extra: Intent.() -> Unit = {}): PendingIntent =
    PendingIntent.getBroadcast(context, 0, Intent(context, MessageReceiver::class.java).setAction(action).setData(data).apply(extra), PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)

  /**
   * To one or to several. A picture goes as one message to all of them; words too where the group came as such ([together]).
   * Else each gets their own SMS (many phone companies carry no picture messages), and all stand in the group's chat.
   * Returns the chat.
   */
  fun send(context: Context, to: List<String>, text: String, picture: String?, sub: Int, together: Boolean): Long {
    val sim = if (sub >= 0) sub else usualSim()
    if (picture != null || together && to.size > 1) return mms(context, to, text, picture, sim)
    val thread = Store.threadOf(context, to)
    for (n in to) {
      val uri = Store.goes(context, n, text, sim, thread) ?: throw IllegalStateException("The phone did not take the message")
      sms(context, uri, n, text, sim)
    }
    return thread
  }

  private fun sms(context: Context, uri: Uri, to: String, text: String, sim: Int, tries: Int = 0) {
    val from = manager(context, sim)
    val parts = from.divideMessage(text)
    val asks = Saved.flag(context, "delivered", true)
    val sent = ArrayList(parts.indices.map { i -> told(context, SENT, uri.buildUpon().fragment("$i").build()) { putExtra("part", i); putExtra("last", i == parts.size - 1); putExtra("tries", tries) } })
    // Asked of the last part only: it says that all has come.
    val came = ArrayList<PendingIntent?>(parts.indices.map { i -> if (asks && i == parts.size - 1) told(context, DELIVERED, uri) else null })
    try {
      from.sendMultipartTextMessage(to, null, parts, sent, came)
    } catch (e: Exception) {
      Log.w(TAG, "Messages: not sent: ${e.javaClass.simpleName}")
      Store.mark(context, uri, "type" to 5)
      throw e
    }
  }

  /** Once more: a tap on "Not sent", or by itself after the phone had no signal. */
  fun again(context: Context, id: String, tries: Int = 0) {
    val uri = Store.uriOf(id)
    if (id[0] == 'm') {
      val file = File(folder(context), "$id.pdu")
      if (!file.exists()) throw IllegalStateException("The picture is not there any more")
      Store.mark(context, uri, "msg_box" to 4)
      post(context, uri, file, -1)
      return
    }
    val row = with(Store) { context.rows(uri, arrayOf("address", "body", "sub_id")) { Triple(it.getString(0), it.getString(1), it.getInt(2)) } }.firstOrNull() ?: return
    Store.mark(context, uri, "type" to 4, "status" to -1)
    sms(context, uri, row.first, row.second, row.third, tries)
  }

  // Pictures

  fun folder(context: Context) = File(context.cacheDir, "messages").apply { mkdirs() }

  private fun mms(context: Context, to: List<String>, text: String, picture: String?, sim: Int): Long {
    val limit = runCatching { manager(context, sim).carrierConfigValues?.getInt(SmsManager.MMS_CONFIG_MAX_MESSAGE_SIZE) }.getOrNull()?.takeIf { it > 50_000 } ?: 300_000
    val parts = ArrayList<Part>()
    if (picture != null) parts += picture(context, Uri.parse(picture), limit - 20_000 - text.length * 3)
    if (text.isNotEmpty()) parts += Part("text/plain", text.toByteArray(), "words.txt", 106)
    val now = System.currentTimeMillis()
    val transaction = "T" + java.lang.Long.toHexString(now)
    val bytes = Pdu.send(transaction, to, "", parts, now / 1000)
    val thread = Store.threadOf(context, to)
    val uri = Store.keep(context, Mms(Pdu.SEND, transaction, to = to, parts = parts), 4, thread, sim, now) ?: throw IllegalStateException("The phone did not take the message")
    val file = File(folder(context), "m${uri.lastPathSegment}.pdu").apply { writeBytes(bytes) }
    post(context, uri, file, sim)
    return thread
  }

  fun share(context: Context, file: File): Uri = FileProvider.getUriForFile(context, "${context.packageName}.messagesfiles", file).also { uri ->
    // The phone's own service reads and writes it, not this app.
    for (reader in listOf("com.android.phone", "com.android.mms.service")) runCatching { context.grantUriPermission(reader, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION) }
  }

  private fun post(context: Context, uri: Uri, file: File, sim: Int) {
    try {
      manager(context, if (sim >= 0) sim else usualSim()).sendMultimediaMessage(context, share(context, file), null, null, told(context, MMS_SENT, uri))
    } catch (e: Exception) {
      Store.mark(context, uri, "msg_box" to 5)
      throw e
    }
  }

  /** Made small enough for the phone company; a moving picture that fits goes as it is. */
  private fun picture(context: Context, from: Uri, most: Int): Part {
    val type = context.contentResolver.getType(from) ?: if (from.path.orEmpty().endsWith(".png")) "image/png" else "image/jpeg"
    if (type == "image/gif") context.contentResolver.openInputStream(from)!!.use { it.readBytes() }.let { if (it.size <= most) return Part(type, it, "picture.gif") }
    var side = 1600
    var quality = 85
    while (true) {
      val bitmap = decode(context, from, side)
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out)
      bitmap.recycle()
      if (out.size() <= most || side < 320) return Part("image/jpeg", out.toByteArray(), "picture.jpg")
      if (quality > 60) quality -= 15 else side = side * 3 / 4
    }
  }

  private fun decode(context: Context, from: Uri, side: Int): Bitmap {
    if (Build.VERSION.SDK_INT >= 28) return ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, from)) { d, info, _ ->
      val part = side / maxOf(info.size.width, info.size.height).toFloat()
      if (part < 1) d.setTargetSize(maxOf(1, (info.size.width * part).toInt()), maxOf(1, (info.size.height * part).toInt()))
      d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    }
    val whole = context.contentResolver.openInputStream(from)!!.use { android.graphics.BitmapFactory.decodeStream(it) }
    val part = minOf(1f, side / maxOf(whole.width, whole.height).toFloat())
    return Bitmap.createScaledBitmap(whole, maxOf(1, (whole.width * part).toInt()), maxOf(1, (whole.height * part).toInt()), true)
  }

  /** Brings a picture message that was announced. */
  fun fetch(context: Context, uri: Uri) {
    val w = Store.waiting(context, uri) ?: return
    if (w.location.isEmpty()) return
    val file = File(folder(context), "came-${uri.lastPathSegment}.pdu")
    if (!file.exists()) file.createNewFile()
    manager(context, w.sub).downloadMultimediaMessage(context, w.location, share(context, file), null, told(context, MMS_CAME, uri))
  }

  fun answer(context: Context, transaction: String, sub: Int) {
    if (transaction.isEmpty()) return
    runCatching {
      val file = File(folder(context), "answer-${UUID.randomUUID()}.pdu").apply { writeBytes(Pdu.answer(transaction)) }
      manager(context, sub).sendMultimediaMessage(context, share(context, file), null, null, null)
    }
  }

  // Later

  private fun list(context: Context) = runCatching { JSONArray(Saved.of(context).getString("later", "[]")) }.getOrDefault(JSONArray())
  private fun save(context: Context, a: JSONArray) = Saved.of(context).edit().putString("later", a.toString()).commit()
  private fun items(context: Context) = list(context).let { a -> (0 until a.length()).map { a.getJSONObject(it) } }

  fun later(context: Context, thread: Long): JSONArray = JSONArray(items(context).filter { it.optString("kind") == "send" && (thread == 0L || it.optLong("thread") == thread) }.sortedBy { it.getLong("at") })

  /** [what]: "kind" (send, again, remind), "at" and what belongs to it. */
  @Synchronized fun plan(context: Context, what: JSONObject): String {
    val id = UUID.randomUUID().toString()
    save(context, list(context).put(what.put("id", id)))
    alarm(context, id, what.getLong("at"))
    return id
  }

  @Synchronized fun drop(context: Context, id: String): JSONObject? {
    val all = items(context)
    save(context, JSONArray(all.filter { it.optString("id") != id }))
    context.getSystemService(AlarmManager::class.java).cancel(due(context, id))
    return all.firstOrNull { it.optString("id") == id }
  }

  private fun due(context: Context, id: String) =
    PendingIntent.getBroadcast(context, 0, Intent(context, MessageReceiver::class.java).setAction(DUE).setData(Uri.parse("later:$id")), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

  private fun alarm(context: Context, id: String, at: Long) {
    val alarms = context.getSystemService(AlarmManager::class.java)
    runCatching {
      if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, due(context, id))
      else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, due(context, id))
    }
  }

  /** After a restart or a change of the clock. */
  fun plansAgain(context: Context) = items(context).forEach { alarm(context, it.getString("id"), maxOf(it.getLong("at"), System.currentTimeMillis() + 3000)) }

  fun isDue(context: Context, id: String) {
    val it = drop(context, id) ?: return
    when (it.optString("kind")) {
      "send" -> {
        val to = it.getJSONArray("to").let { a -> (0 until a.length()).map(a::getString) }
        runCatching { send(context, to, it.optString("text"), it.optString("picture").ifEmpty { null }, it.optInt("sub", -1), it.optBoolean("together")) }
          .onFailure { e -> Log.w(TAG, "Messages: later: ${e.javaClass.simpleName}"); Notes.failed(context, Store.threadOf(context, to)) }
      }
      "again" -> runCatching { again(context, it.getString("message"), it.optInt("tries")) }
      "remind" -> Notes.remind(context, it.getLong("thread"), it.optString("text"))
    }
  }
}
