package com.phonethemes.messages

import android.app.Activity
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.provider.Telephony
import android.telephony.SmsManager
import android.telephony.SmsMessage
import android.util.Log
import android.widget.Toast
import androidx.core.app.RemoteInput
import java.io.File
import java.util.concurrent.Executors

/** Everything that happens while the app is closed: what comes in, what became of what went out, and the buttons of a notification. */
open class MessageReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val result = resultCode
    val later = goAsync()
    WORK.execute {
      runCatching { handle(context.applicationContext, intent, result) }.onFailure { Log.w(TAG, "Messages: ${intent.action?.substringAfterLast('.')}: $it") }
      runCatching { later.finish() }
    }
  }

  private fun handle(context: Context, intent: Intent, result: Int) {
    val data = intent.data
    val thread = intent.getLongExtra("thread", 0)
    when (intent.action) {
      Telephony.Sms.Intents.SMS_DELIVER_ACTION -> came(context, intent)
      Telephony.Sms.Intents.WAP_PUSH_DELIVER_ACTION -> announced(context, intent)
      Sending.SENT -> sent(context, data ?: return, intent, result)
      Sending.DELIVERED -> delivered(context, data ?: return, intent)
      Sending.MMS_SENT -> {
        val uri = data ?: return
        val file = File(Sending.folder(context), "m${uri.lastPathSegment}.pdu")
        val said = intent.getByteArrayExtra(SmsManager.EXTRA_MMS_DATA)?.let(Pdu::read)
        val ok = result == Activity.RESULT_OK && (said == null || said.status == 0 || said.status == Pdu.OK)
        Store.mark(context, uri, "msg_box" to if (ok) 2 else 5)
        if (ok) file.delete() else { Log.w(TAG, "Messages: picture not sent: $result, ${said?.status}"); threadOf(context, uri)?.let { Notes.failed(context, it) } }
      }
      Sending.MMS_CAME -> fetched(context, data ?: return, result)
      Sending.DUE -> Sending.isDue(context, data?.schemeSpecificPart ?: return)
      Notes.READ -> { Store.read(context, thread); Notes.away(context, thread) }
      Notes.COPY -> {
        val code = intent.getStringExtra("code") ?: return
        android.os.Handler(context.mainLooper).post { Notes.copy(context, code); if (Build.VERSION.SDK_INT < 33) Toast.makeText(context, "Copied $code", Toast.LENGTH_SHORT).show() }
        Store.read(context, thread)
        Notes.away(context, thread)
      }
      Notes.REPLY -> {
        val words = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(Notes.WORDS)?.toString()?.trim().orEmpty()
        val to = Store.numbers(context, thread)
        if (words.isEmpty() || to.isEmpty()) return
        runCatching { Sending.send(context, to, words, null, -1, to.size > 1) }.onFailure { Notes.failed(context, thread) }
        Store.read(context, thread)
        Notes.away(context, thread)
      }
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED -> Sending.plansAgain(context)
    }
    MessagesFront.changed()
  }

  private fun threadOf(context: Context, uri: Uri) = with(Store) { context.rows(uri, arrayOf("thread_id")) { it.getLong(0) } }.firstOrNull()

  private fun sim(intent: Intent) = intent.getIntExtra("android.telephony.extra.SUBSCRIPTION_INDEX", intent.getIntExtra("subscription", -1))

  private fun came(context: Context, intent: Intent) {
    val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent)?.filterNotNull().orEmpty()
    val first = parts.firstOrNull() ?: return
    val body = parts.joinToString("") { it.displayMessageBody ?: it.messageBody ?: "" }
    val uri = Store.came(context, first.displayOriginatingAddress ?: "Unknown", body, first.timestampMillis, sim(intent)) ?: return
    // For the row over the keys of the theme's own keyboard, for three minutes.
    Codes.find(body)?.let { context.getSharedPreferences("keyboard", Context.MODE_PRIVATE).edit().putString("code", "$it ${System.currentTimeMillis()}").apply() }
    threadOf(context, uri)?.let { Notes.show(context, it) }
    Store.dropCodes(context)
  }

  private fun announced(context: Context, intent: Intent) {
    val m = intent.getByteArrayExtra("data")?.let(Pdu::read) ?: return
    if (m.kind != Pdu.ANNOUNCED || Store.announced(context, m.transaction)) return
    val sub = sim(intent)
    val uri = Store.keep(context, m, 1, Store.threadOf(context, listOf(m.from.ifEmpty { "Unknown" })), sub, System.currentTimeMillis()) ?: return
    runCatching { Sending.fetch(context, uri) }.onFailure { threadOf(context, uri)?.let { t -> Notes.show(context, t) } }
  }

  private fun fetched(context: Context, uri: Uri, result: Int) {
    val file = File(Sending.folder(context), "came-${uri.lastPathSegment}.pdu")
    val m = if (result == Activity.RESULT_OK && file.length() > 0) Pdu.read(file.readBytes()) else null
    file.delete()
    val old = Store.waiting(context, uri) ?: return
    val before = threadOf(context, uri)
    // It stays in the chat as "Picture message: tap to get it".
    if (m == null || m.kind != Pdu.FETCHED) { Log.w(TAG, "Messages: picture not fetched: $result"); before?.let { Notes.show(context, it) }; return }
    // In a group the chat is with all of them, but for this phone's own number.
    val own = ownNumbers(context, old.sub)
    val others = (m.to + m.cc).filter { Store.key(it) !in own && Store.key(it) != Store.key(m.from) }
    val thread = if (own.isEmpty() || others.isEmpty()) before ?: Store.threadOf(context, listOf(m.from)) else Store.threadOf(context, listOf(m.from) + others)
    val kept = Mms(m.kind, old.transaction, m.from, m.to, m.cc, m.subject, m.date, m.messageId, "", m.size, 0, m.parts)
    if (Store.keep(context, kept, 1, thread, old.sub, System.currentTimeMillis()) == null) return
    context.contentResolver.delete(uri, null, null)
    Sending.answer(context, old.transaction, old.sub)
    Notes.show(context, thread)
  }

  private fun ownNumbers(context: Context, sub: Int): Set<String> = runCatching {
    val subs = context.getSystemService(android.telephony.SubscriptionManager::class.java)
    @Suppress("DEPRECATION")
    val number = if (Build.VERSION.SDK_INT >= 33) subs.getPhoneNumber(sub) else subs.getActiveSubscriptionInfo(sub)?.number
    setOfNotNull(number?.takeIf { it.isNotBlank() }?.let(Store::key))
  }.getOrDefault(emptySet())

  private fun sent(context: Context, whole: Uri, intent: Intent, result: Int) {
    val uri = whole.buildUpon().fragment(null).build()
    if (result == Activity.RESULT_OK) {
      // One part that did not go is enough: what comes after it does not change that.
      if (intent.getBooleanExtra("last", true) && typeOf(context, uri) != 5) Store.mark(context, uri, "type" to 2)
      return
    }
    if (typeOf(context, uri) == 5) return
    val tries = intent.getIntExtra("tries", 0)
    Log.w(TAG, "Messages: not sent: $result, try ${tries + 1}")
    val away = result == SmsManager.RESULT_ERROR_NO_SERVICE || result == SmsManager.RESULT_ERROR_RADIO_OFF
    if (away && tries < WAITS.size && intent.getIntExtra("part", 0) == 0) {
      // No signal for the moment: once more by itself.
      Sending.plan(context, org.json.JSONObject().put("kind", "again").put("message", "s${uri.lastPathSegment}").put("tries", tries + 1).put("at", System.currentTimeMillis() + WAITS[tries]))
      return
    }
    if (away && tries < WAITS.size) return
    Store.mark(context, uri, "type" to 5, "error_code" to result)
    threadOf(context, uri)?.let { Notes.failed(context, it) }
  }

  private fun typeOf(context: Context, uri: Uri) = with(Store) { context.rows(uri, arrayOf("type")) { it.getInt(0) } }.firstOrNull()

  private fun delivered(context: Context, uri: Uri, intent: Intent) {
    val pdu = intent.getByteArrayExtra("pdu") ?: return
    val status = (if (Build.VERSION.SDK_INT >= 23) SmsMessage.createFromPdu(pdu, intent.getStringExtra("format")) else return)?.status ?: return
    if (status == 0) Store.mark(context, uri, "status" to 0) else if (status >= 64) Store.mark(context, uri, "status" to 64)
  }

  companion object {
    private const val TAG = "PhoneThemes"
    private val WAITS = longArrayOf(30_000, 120_000, 600_000)
    /** One after the other: two parts of the same message must not be told of at the same time. */
    val WORK = Executors.newSingleThreadExecutor()!!
  }
}

/** "Can't talk now": the answer to a call in words, which Android asks the message app to send. */
class AnswerService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null
  override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int {
    val to = intent?.data?.schemeSpecificPart?.substringBefore('?')
    val words = intent?.getStringExtra(Intent.EXTRA_TEXT)
    if (!to.isNullOrBlank() && !words.isNullOrBlank()) MessageReceiver.WORK.execute {
      runCatching { Sending.send(applicationContext, to.split(',', ';').filter { it.isNotBlank() }, words, null, -1, false) }
      stopSelf(id)
    } else stopSelf(id)
    return START_NOT_STICKY
  }
}

/** What the phone itself sends, and only it: each needs a permission of its own in the manifest. */
class SmsCame : MessageReceiver()
class MmsCame : MessageReceiver()
