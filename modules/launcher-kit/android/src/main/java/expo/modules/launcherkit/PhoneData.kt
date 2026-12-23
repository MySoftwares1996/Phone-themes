package expo.modules.launcherkit

import android.content.Context
import android.provider.CallLog
import android.provider.ContactsContract.CommonDataKinds.Phone

/** Data for the Recent calls and Favourites widgets. Read on the phone, never sent anywhere. */
object PhoneData {
  /** The latest calls, newest first (needs READ_CALL_LOG). */
  fun recents(context: Context, limit: Int): List<Map<String, Any?>> {
    val out = mutableListOf<Map<String, Any?>>()
    context.contentResolver.query(
      CallLog.Calls.CONTENT_URI,
      arrayOf(CallLog.Calls._ID, CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME, CallLog.Calls.TYPE, CallLog.Calls.DATE),
      null, null, "${CallLog.Calls.DATE} DESC"
    )?.use { c ->
      while (c.moveToNext() && out.size < limit) {
        val type = when (c.getInt(3)) {
          CallLog.Calls.OUTGOING_TYPE -> "outgoing"
          CallLog.Calls.MISSED_TYPE -> "missed"
          CallLog.Calls.REJECTED_TYPE, CallLog.Calls.BLOCKED_TYPE -> "declined"
          else -> "incoming"
        }
        out.add(
          mapOf(
            "id" to c.getLong(0).toString(),
            "number" to (c.getString(1) ?: ""),
            "name" to c.getString(2)?.takeIf { it.isNotBlank() },
            "type" to type,
            "date" to c.getLong(4).toDouble()
          )
        )
      }
    }
    return out
  }

  /** Every contact with a phone number, sorted by name, with its first number (needs READ_CONTACTS). */
  fun contacts(context: Context): List<Map<String, Any?>> {
    val byContact = LinkedHashMap<Long, Map<String, Any?>>()
    context.contentResolver.query(
      Phone.CONTENT_URI,
      arrayOf(Phone.CONTACT_ID, Phone.DISPLAY_NAME, Phone.NUMBER, Phone.STARRED),
      null, null, "${Phone.DISPLAY_NAME} COLLATE NOCASE ASC"
    )?.use { c ->
      while (c.moveToNext()) {
        val id = c.getLong(0)
        val number = c.getString(2) ?: continue
        if (id in byContact) continue
        byContact[id] = mapOf(
          "id" to id.toString(),
          "name" to (c.getString(1) ?: number),
          "starred" to (c.getInt(3) == 1),
          "number" to number
        )
      }
    }
    return byContact.values.toList()
  }
}
