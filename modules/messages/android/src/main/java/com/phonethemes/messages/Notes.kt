package com.phonethemes.messages

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.Person as Someone
import androidx.core.app.RemoteInput
import androidx.core.graphics.drawable.IconCompat

/** The notifications of messages: one for each chat, to be answered right there. */
object Notes {
  /** By its name the launcher knows whose these are, though they come from its own package. */
  const val CHANNEL = "messages"
  private const val QUIET = "messages_quiet"
  private const val TAG = "message"
  const val REPLY = "com.phonethemes.messages.REPLY"
  const val READ = "com.phonethemes.messages.READ"
  const val COPY = "com.phonethemes.messages.COPY"
  const val WORDS = "words"

  private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)

  private fun channels(context: Context) {
    if (Build.VERSION.SDK_INT < 26) return
    manager(context).createNotificationChannel(NotificationChannel(CHANNEL, "Messages", NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
    manager(context).createNotificationChannel(NotificationChannel(QUIET, "Messages without a sound", NotificationManager.IMPORTANCE_LOW))
  }

  private fun act(context: Context, action: String, thread: Long, open: Boolean = false, extra: Intent.() -> Unit = {}): PendingIntent =
    PendingIntent.getBroadcast(context, 0, Intent(context, MessageReceiver::class.java).setAction(action).setData(Uri.parse("chat:$thread")).putExtra("thread", thread).apply(extra),
      PendingIntent.FLAG_UPDATE_CURRENT or if (open) (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0) else PendingIntent.FLAG_IMMUTABLE)

  private fun opens(context: Context, thread: Long): PendingIntent =
    PendingIntent.getActivity(context, 0, Intent(context, MessagesActivity::class.java).setAction(Intent.ACTION_VIEW).setData(Uri.parse("chat:$thread")).putExtra(MessagesActivity.THREAD, thread).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

  private fun face(context: Context, person: Person?) = person?.photo?.let { runCatching { context.contentResolver.openInputStream(Uri.parse(it))!!.use(BitmapFactory::decodeStream) }.getOrNull() }

  /** [thread] has something new; a quiet one makes no sound, the one that is open right now no notification. */
  fun show(context: Context, thread: Long, loud: Boolean = true) {
    if (MessagesFront.openChat == thread && MessagesFront.shown) { Store.read(context, thread); return }
    if (Saved.quiet(context, thread)) return
    channels(context)
    val all = Store.messages(context, thread, Long.MAX_VALUE / 4, 8).let { a -> (0 until a.length()).map { a.getJSONObject(it) } }
    // Those that have not been read yet stand at the front of the list.
    val fresh = all.takeWhile { !it.getBoolean("mine") }.take(5).reversed()
    val newest = fresh.lastOrNull() ?: return
    val numbers = Store.numbers(context, thread)
    val group = numbers.size > 1
    val style = NotificationCompat.MessagingStyle(Someone.Builder().setName("You").build())
    fun nameOf(number: String) = Store.person(context, number)?.name ?: number
    if (group) { style.isGroupConversation = true; style.conversationTitle = numbers.joinToString { nameOf(it) } }
    for (m in fresh) {
      val from = m.optString("from").ifEmpty { numbers.firstOrNull() ?: "" }
      val person = Store.person(context, from)
      val who = Someone.Builder().setName(person?.name ?: from.ifEmpty { "Message" }).setKey(from)
      face(context, person)?.let { who.setIcon(IconCompat.createWithBitmap(it)) }
      val words = m.optString("text").ifEmpty { if (m.optString("state") == "waits") "Picture message" else "Picture" }
      style.addMessage(words, m.getLong("at"), who.build())
    }
    val sender = numbers.firstOrNull() ?: ""
    val b = NotificationCompat.Builder(context, if (loud) CHANNEL else QUIET)
      .setSmallIcon(R.drawable.messages_sign).setStyle(style).setCategory(NotificationCompat.CATEGORY_MESSAGE).setContentIntent(opens(context, thread)).setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_HIGH).setWhen(newest.getLong("at")).setShowWhen(true).setColor(0xFF34C759.toInt()).setOnlyAlertOnce(!loud).setNumber(fresh.size)
      .setDeleteIntent(act(context, READ, thread) { putExtra("seen", true) })
    face(context, Store.person(context, sender))?.let(b::setLargeIcon)
    val code = newest.optString("code").takeIf { !newest.isNull("code") && it.isNotEmpty() }
    if (code != null) b.addAction(0, "Copy $code", act(context, COPY, thread) { putExtra("code", code) })
    // A sender with letters for a name (a bank) takes no answer.
    if (sender.any(Char::isDigit) && sender.none(Char::isLetter)) b.addAction(
      NotificationCompat.Action.Builder(0, "Reply", act(context, REPLY, thread, open = true)).addRemoteInput(RemoteInput.Builder(WORDS).setLabel("Message").build()).setAllowGeneratedReplies(true).setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY).build()
    )
    b.addAction(NotificationCompat.Action.Builder(0, "Mark as read", act(context, READ, thread)).setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ).build())
    runCatching { manager(context).notify(TAG, thread.toInt(), b.build()) }
  }

  fun away(context: Context, thread: Long) = manager(context).cancel(TAG, thread.toInt())

  private fun word(context: Context, thread: Long, title: String, text: String, tag: String) {
    channels(context)
    runCatching {
      manager(context).notify(tag, thread.toInt(), NotificationCompat.Builder(context, CHANNEL).setSmallIcon(R.drawable.messages_sign).setContentTitle(title).setContentText(text)
        .setStyle(NotificationCompat.BigTextStyle().bigText(text)).setContentIntent(opens(context, thread)).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH).setColor(0xFF34C759.toInt()).build())
    }
  }

  private fun title(context: Context, thread: Long) = Store.numbers(context, thread).joinToString { Store.person(context, it)?.name ?: it }.ifEmpty { "Message" }
  fun failed(context: Context, thread: Long) = word(context, thread, "Not sent", "Your message to ${title(context, thread)} did not go. Tap to try again.", "failed")
  fun remind(context: Context, thread: Long, text: String) = word(context, thread, "Reminder: ${title(context, thread)}", text, "remind")

  fun copy(context: Context, code: String) {
    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("code", code))
  }
}
