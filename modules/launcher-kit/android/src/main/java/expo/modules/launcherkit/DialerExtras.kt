package expo.modules.launcherkit

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.telecom.PhoneAccount
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager

/** The phone's SIMs as Android's calling accounts: slot (1, 2), the carrier's name and the account to call with. */
object Sims {
  class Sim(val slot: Int, val name: String, val handle: PhoneAccountHandle)

  private var cached: List<Sim> = emptyList()
  private var cachedAt = 0L

  /** Needs "Phone" access (READ_PHONE_STATE); empty without it. Kept for a few seconds: calls read it often. */
  fun list(context: Context): List<Sim> {
    val now = System.currentTimeMillis()
    if (now - cachedAt < 10_000) return cached
    cached = read(context)
    cachedAt = now
    return cached
  }

  private fun read(context: Context): List<Sim> {
    return try {
      val telecom = context.getSystemService(TelecomManager::class.java) ?: return emptyList()
      val tm = context.getSystemService(TelephonyManager::class.java)
      val subs = try {
        context.getSystemService(SubscriptionManager::class.java)?.activeSubscriptionInfoList
      } catch (e: SecurityException) {
        null
      } ?: emptyList()
      val handles = telecom.callCapablePhoneAccounts.filter { h ->
        val account = try { telecom.getPhoneAccount(h) } catch (e: Exception) { null }
        account == null || account.hasCapabilities(PhoneAccount.CAPABILITY_SIM_SUBSCRIPTION)
      }
      handles.mapIndexed { i, h ->
        val subId = if (Build.VERSION.SDK_INT >= 30 && tm != null) {
          try { tm.getSubscriptionId(h) } catch (e: Exception) { -1 }
        } else {
          -1
        }
        val info = subs.firstOrNull { it.subscriptionId == subId }
          ?: subs.firstOrNull { it.subscriptionId.toString() == h.id }
          ?: (if (subs.size == handles.size) subs.sortedBy { it.simSlotIndex }.getOrNull(i) else null)
        val slot = (info?.simSlotIndex ?: i) + 1
        val label = info?.carrierName?.toString()?.takeIf { it.isNotBlank() }
          ?: info?.displayName?.toString()?.takeIf { it.isNotBlank() }
          ?: (try { telecom.getPhoneAccount(h)?.label?.toString() } catch (e: Exception) { null })
          ?: "SIM $slot"
        Sim(slot, label, h)
      }.sortedBy { it.slot }
    } catch (e: SecurityException) {
      emptyList()
    } catch (e: Exception) {
      emptyList()
    }
  }

  fun slotOf(context: Context, accountId: String?): Int? {
    if (accountId.isNullOrBlank()) return null
    return list(context).firstOrNull { it.handle.id == accountId }?.slot
  }

  fun forSlot(context: Context, slot: Int): Sim? = list(context).firstOrNull { it.slot == slot }

  fun toMaps(context: Context): List<Map<String, Any?>> =
    list(context).map { mapOf("slot" to it.slot, "name" to it.name) }

  /** Starts a call on the given SIM (or Android's choice when [slot] is null or unknown). */
  fun placeCall(context: Context, number: String, slot: Int?): Boolean {
    val telecom = context.getSystemService(TelecomManager::class.java) ?: return false
    val extras = Bundle()
    slot?.let { forSlot(context, it) }?.let { extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, it.handle) }
    telecom.placeCall(Uri.fromParts("tel", number, null), extras)
    return true
  }
}

/** Contact changes the Phone app makes: starring (favourites) and the owner's own card. */
object ContactEdits {
  /** Marks a contact as a favourite or not. Needs WRITE_CONTACTS; false without it. */
  fun setStarred(context: Context, id: String, starred: Boolean): Boolean {
    return try {
      val values = ContentValues().apply { put(ContactsContract.Contacts.STARRED, if (starred) 1 else 0) }
      context.contentResolver.update(
        ContactsContract.Contacts.CONTENT_URI, values, "${ContactsContract.Contacts._ID}=?", arrayOf(id)
      ) > 0
    } catch (e: SecurityException) {
      false
    } catch (e: Exception) {
      false
    }
  }

  /** The phone owner's card ("Me" in Contacts) and their own numbers, as far as Android tells them. */
  fun myCard(context: Context): Map<String, Any?> {
    var name: String? = null
    val numbers = mutableListOf<Map<String, String>>()
    fun add(number: String?, label: String) {
      val n = number?.trim().orEmpty()
      if (n.isEmpty()) return
      val digits = n.filter { it.isDigit() }.takeLast(10)
      if (numbers.none { it["number"]!!.filter { c -> c.isDigit() }.takeLast(10) == digits }) {
        numbers.add(mapOf("number" to n, "label" to label))
      }
    }
    try {
      context.contentResolver.query(
        ContactsContract.Profile.CONTENT_URI, arrayOf(ContactsContract.Profile.DISPLAY_NAME), null, null, null
      )?.use { c -> if (c.moveToFirst()) name = c.getString(0)?.takeIf { it.isNotBlank() } }
      context.contentResolver.query(
        Uri.withAppendedPath(ContactsContract.Profile.CONTENT_URI, ContactsContract.Contacts.Data.CONTENT_DIRECTORY),
        arrayOf(Phone.NUMBER, Phone.TYPE, Phone.LABEL),
        "${ContactsContract.Data.MIMETYPE}=?", arrayOf(Phone.CONTENT_ITEM_TYPE), null
      )?.use { c ->
        while (c.moveToNext()) add(c.getString(0), Phone.getTypeLabel(context.resources, c.getInt(1), c.getString(2)).toString())
      }
    } catch (e: Exception) {
    }
    // The SIMs' own numbers, when the carrier stores them.
    try {
      val sm = context.getSystemService(SubscriptionManager::class.java)
      sm?.activeSubscriptionInfoList?.sortedBy { it.simSlotIndex }?.forEach { info ->
        val number = if (Build.VERSION.SDK_INT >= 33) {
          try { sm.getPhoneNumber(info.subscriptionId) } catch (e: Exception) { null }
        } else {
          @Suppress("DEPRECATION")
          info.number
        }
        add(number, "SIM ${info.simSlotIndex + 1}")
      }
    } catch (e: Exception) {
    }
    return mapOf("name" to name, "numbers" to numbers)
  }
}

/** "Remind me" on an incoming call: a notification to call back later, with a Call back button. */
object CallReminders {
  const val ACTION_REMIND = "expo.modules.launcherkit.CALL_REMINDER"
  const val ACTION_CALL_BACK = "expo.modules.launcherkit.CALL_BACK"
  private const val CHANNEL = "call_reminders"

  fun schedule(context: Context, name: String?, number: String, minutes: Int): Boolean {
    return try {
      val am = context.getSystemService(AlarmManager::class.java) ?: return false
      val intent = Intent(context, CallActionReceiver::class.java)
        .setAction(ACTION_REMIND)
        .putExtra("name", name)
        .putExtra("number", number)
      val pi = PendingIntent.getBroadcast(
        context, number.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      // Inexact is fine for a call-back reminder and needs no extra permission.
      am.set(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + minutes.coerceIn(1, 24 * 60) * 60_000L, pi)
      true
    } catch (e: Exception) {
      false
    }
  }

  fun show(context: Context, name: String?, number: String) {
    val nm = context.getSystemService(NotificationManager::class.java) ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Call reminders", NotificationManager.IMPORTANCE_HIGH))
    }
    val id = number.hashCode()
    val open = PendingIntent.getActivity(
      context, id,
      Intent(context, DialerActivity::class.java)
        .setAction(Intent.ACTION_DIAL)
        .setData(Uri.fromParts("tel", number, null))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val callBack = PendingIntent.getBroadcast(
      context, id + 1,
      Intent(context, CallActionReceiver::class.java).setAction(ACTION_CALL_BACK).putExtra("number", number),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val who = name?.takeIf { it.isNotBlank() } ?: number
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
    val n = builder
      .setSmallIcon(android.R.drawable.sym_call_missed)
      .setContentTitle("Call back $who")
      .setContentText("You asked to be reminded")
      .setCategory(Notification.CATEGORY_REMINDER)
      .setContentIntent(open)
      .setAutoCancel(true)
      .addAction(Notification.Action.Builder(null, "Call back", callBack).build())
      .build()
    try {
      nm.notify("call_reminder", id, n)
    } catch (e: SecurityException) {
    }
  }

  fun callBack(context: Context, number: String) {
    context.getSystemService(NotificationManager::class.java)?.cancel("call_reminder", number.hashCode())
    try {
      Sims.placeCall(context, number, null)
    } catch (e: Exception) {
      context.startActivity(
        Intent(context, DialerActivity::class.java).setAction(Intent.ACTION_DIAL)
          .setData(Uri.fromParts("tel", number, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }
  }
}
