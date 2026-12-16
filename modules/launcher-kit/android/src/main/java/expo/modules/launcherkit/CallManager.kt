package expo.modules.launcherkit

import android.app.Activity
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.VideoProfile
import java.lang.ref.WeakReference

/**
 * The calls Android hands to this app while it is the default phone app
 * (through DialerCallService), and the controls the call screen uses.
 * JS polls [version] and reads [snapshot] when it changes.
 */
object CallManager {
  private val calls = mutableListOf<Call>()
  private val ids = HashMap<Call, String>()
  private val remoteHeld = HashSet<Call>()
  private var nextId = 1

  @Volatile var version = 0
    private set

  var service: DialerCallService? = null
  var activity: WeakReference<Activity>? = null

  private val main = Handler(Looper.getMainLooper())

  private val callback = object : Call.Callback() {
    override fun onStateChanged(call: Call, state: Int) = changed()
    override fun onDetailsChanged(call: Call, details: Call.Details) = changed()

    /** The carrier tells us when the other person puts the call on hold, or takes it off. */
    override fun onConnectionEvent(call: Call, event: String?, extras: Bundle?) {
      when (event) {
        "android.telecom.event.CALL_REMOTELY_HELD" -> remoteHeld.add(call)
        // The SDK has no public constants for these two events; they are the carrier's remote hold and unhold.
        "android.telecom.event.CALL_REMOTELY_UNHELD" -> remoteHeld.remove(call)
      }
      changed()
    }
  }

  fun changed() {
    version++
    // The call screen may show over the lock screen only while there is a call.
    activity?.get()?.let { a -> main.post { showOverLockScreen(a, hasCalls()) } }
  }

  fun add(call: Call) {
    synchronized(calls) {
      calls.add(call)
      ids[call] = (nextId++).toString()
    }
    call.registerCallback(callback)
    changed()
  }

  fun remove(call: Call) {
    call.unregisterCallback(callback)
    synchronized(calls) {
      calls.remove(call)
      ids.remove(call)
      remoteHeld.remove(call)
    }
    changed()
  }

  fun hasCalls(): Boolean = synchronized(calls) { calls.isNotEmpty() }

  fun hasRinging(): Boolean = synchronized(calls) { calls.any { stateOf(it) == Call.STATE_RINGING } }

  fun ringing(): Call? = synchronized(calls) { calls.firstOrNull { stateOf(it) == Call.STATE_RINGING } }

  private fun find(id: String): Call? = synchronized(calls) { ids.entries.firstOrNull { it.value == id }?.key }

  @Suppress("DEPRECATION")
  private fun stateOf(call: Call): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) call.details.state else call.state

  private fun stateName(state: Int): String = when (state) {
    Call.STATE_NEW, Call.STATE_CONNECTING, Call.STATE_DIALING, Call.STATE_PULLING_CALL -> "dialing"
    Call.STATE_RINGING -> "ringing"
    Call.STATE_ACTIVE -> "active"
    Call.STATE_HOLDING -> "holding"
    Call.STATE_DISCONNECTING, Call.STATE_DISCONNECTED -> "ended"
    Call.STATE_SELECT_PHONE_ACCOUNT -> "selectSim"
    else -> "dialing"
  }

  fun numberOf(call: Call): String = call.details.handle?.schemeSpecificPart ?: ""

  fun nameOf(context: Context, call: Call): String? {
    val details = call.details
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      details.contactDisplayName?.takeIf { it.isNotBlank() }?.let { return it }
    }
    details.callerDisplayName?.takeIf { it.isNotBlank() }?.let { return it }
    return DialerData.contactName(context, numberOf(call))
  }

  fun snapshot(context: Context): List<Map<String, Any?>> {
    val list = synchronized(calls) { calls.toList() }
    return list.map { call ->
      val details = call.details
      mapOf(
        "id" to ids[call],
        "number" to numberOf(call),
        "name" to nameOf(context, call),
        "state" to stateName(stateOf(call)),
        "connectedAt" to details.connectTimeMillis.takeIf { it > 0 }?.toDouble(),
        "canHold" to details.can(Call.Details.CAPABILITY_HOLD),
        "canMerge" to details.can(Call.Details.CAPABILITY_MERGE_CONFERENCE),
        "conference" to details.hasProperty(Call.Details.PROPERTY_CONFERENCE),
        "parentId" to call.parent?.let { ids[it] },
        "remoteHeld" to remoteHeld.contains(call),
        // Which SIM the call is on (1, 2), when the phone has more than one.
        "sim" to details.accountHandle?.id?.let { Sims.slotOf(context, it) },
        "outgoing" to (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && details.callDirection == Call.Details.DIRECTION_OUTGOING)
      )
    }
  }

  @Suppress("DEPRECATION")
  fun audio(): Map<String, Any?> {
    val state: CallAudioState? = service?.callAudioState
    val mask = state?.supportedRouteMask ?: 0
    val routes = mutableListOf<String>()
    if (mask and CallAudioState.ROUTE_EARPIECE != 0) routes.add("earpiece")
    if (mask and CallAudioState.ROUTE_WIRED_HEADSET != 0) routes.add("wired")
    if (mask and CallAudioState.ROUTE_BLUETOOTH != 0) routes.add("bluetooth")
    if (mask and CallAudioState.ROUTE_SPEAKER != 0) routes.add("speaker")
    val route = when (state?.route) {
      CallAudioState.ROUTE_SPEAKER -> "speaker"
      CallAudioState.ROUTE_BLUETOOTH -> "bluetooth"
      CallAudioState.ROUTE_WIRED_HEADSET -> "wired"
      else -> "earpiece"
    }
    // The device's name needs the Bluetooth permission on newer Android; without it the screen says "Bluetooth earbuds".
    val bluetoothName = try {
      state?.activeBluetoothDevice?.name
    } catch (e: SecurityException) {
      null
    }
    return mapOf(
      "muted" to (state?.isMuted ?: false),
      "speaker" to (state?.route == CallAudioState.ROUTE_SPEAKER),
      "bluetooth" to (state?.route == CallAudioState.ROUTE_BLUETOOTH),
      "route" to route,
      "routes" to routes,
      "bluetoothName" to bluetoothName
    )
  }

  fun answer(id: String) = find(id)?.answer(VideoProfile.STATE_AUDIO_ONLY)

  fun answerRinging() = ringing()?.answer(VideoProfile.STATE_AUDIO_ONLY)

  fun hangup(id: String) {
    val call = find(id) ?: return
    if (stateOf(call) == Call.STATE_RINGING) call.reject(false, null) else call.disconnect()
  }

  /** Joins the calls into one conference: the carrier's merge when offered, else this call with another one. */
  fun merge(id: String) {
    val call = find(id) ?: return
    if (call.details.can(Call.Details.CAPABILITY_MERGE_CONFERENCE)) {
      call.mergeConference()
      return
    }
    val other = synchronized(calls) { calls.firstOrNull { it !== call && it.parent == null } } ?: return
    call.conference(other)
  }

  /** Takes one person out of a conference to talk privately. */
  fun split(id: String) {
    find(id)?.splitFromConference()
  }

  fun declineRinging() = ringing()?.reject(false, null)

  fun hold(id: String, on: Boolean) {
    val call = find(id) ?: return
    if (on) call.hold() else call.unhold()
  }

  fun dtmf(id: String, digit: Char) {
    val call = find(id) ?: return
    call.playDtmfTone(digit)
    main.postDelayed({ call.stopDtmfTone() }, 160)
  }

  fun setMuted(on: Boolean) {
    service?.setMuted(on)
    version++
  }

  @Suppress("DEPRECATION")
  fun setSpeaker(on: Boolean) {
    service?.setAudioRoute(if (on) CallAudioState.ROUTE_SPEAKER else CallAudioState.ROUTE_WIRED_OR_EARPIECE)
    version++
  }

  /** Sends the call's sound to "earpiece", "speaker", "bluetooth" or "wired". */
  @Suppress("DEPRECATION")
  fun setRoute(route: String) {
    val target = when (route) {
      "speaker" -> CallAudioState.ROUTE_SPEAKER
      "bluetooth" -> CallAudioState.ROUTE_BLUETOOTH
      "wired" -> CallAudioState.ROUTE_WIRED_HEADSET
      else -> CallAudioState.ROUTE_EARPIECE
    }
    service?.setAudioRoute(target)
    version++
  }

  fun showOverLockScreen(activity: Activity, show: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      activity.setShowWhenLocked(show)
      activity.setTurnScreenOn(show)
    }
  }
}

/** Contacts and call history for the dialer. */
object DialerData {
  /** The latest calls, newest first (needs READ_CALL_LOG). */
  /** The same number key the app uses: the last 10 digits (a short code as it is). */
  private fun keyOf(number: String): String {
    val digits = number.filter { it.isDigit() }
    return if (digits.length >= 7) digits.takeLast(10) else number.trim()
  }

  /**
   * Recent calls, newest first. With [only] (number keys, see [keyOf]) just the calls with those numbers:
   * one person's history is read without handing every call in the log to the app.
   */
  fun recents(context: Context, limit: Int, only: Set<String>? = null): List<Map<String, Any?>> {
    val out = mutableListOf<Map<String, Any?>>()
    val projection = arrayOf(
      CallLog.Calls._ID, CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME,
      CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.DURATION,
      CallLog.Calls.PHONE_ACCOUNT_ID, CallLog.Calls.CACHED_NUMBER_TYPE, CallLog.Calls.CACHED_NUMBER_LABEL,
      CallLog.Calls.GEOCODED_LOCATION
    )
    val sims = Sims.list(context)
    context.contentResolver.query(
      CallLog.Calls.CONTENT_URI, projection, null, null, "${CallLog.Calls.DATE} DESC"
    )?.use { c ->
      while (c.moveToNext() && out.size < limit) {
        if (only != null && keyOf(c.getString(1) ?: "") !in only) continue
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
            "date" to c.getLong(4).toDouble(),
            "duration" to c.getLong(5).toDouble(),
            "sim" to c.getString(6)?.let { id -> sims.firstOrNull { it.handle.id == id }?.slot },
            // "mobile", "work"… for a saved number; the place ("India") for an unknown one.
            "label" to (if (c.getString(2).isNullOrBlank()) null else {
              val t = c.getInt(7)
              val l = c.getString(8)
              if (t > 0 || !l.isNullOrBlank()) Phone.getTypeLabel(context.resources, t, l).toString() else null
            }),
            "geo" to c.getString(9)?.takeIf { it.isNotBlank() }
          )
        )
      }
    }
    return out
  }

  /** Every contact with a phone number, sorted by name (needs READ_CONTACTS). */
  fun contacts(context: Context): List<Map<String, Any?>> {
    val byContact = LinkedHashMap<Long, MutableMap<String, Any?>>()
    context.contentResolver.query(
      Phone.CONTENT_URI,
      arrayOf(Phone.CONTACT_ID, Phone.DISPLAY_NAME, Phone.NUMBER, Phone.STARRED, Phone.TYPE, Phone.LABEL),
      null, null, "${Phone.DISPLAY_NAME} COLLATE NOCASE ASC"
    )?.use { c ->
      while (c.moveToNext()) {
        val id = c.getLong(0)
        val number = c.getString(2) ?: continue
        val label = Phone.getTypeLabel(context.resources, c.getInt(4), c.getString(5)).toString()
        val entry = byContact.getOrPut(id) {
          mutableMapOf(
            "id" to id.toString(),
            "name" to (c.getString(1) ?: number),
            "starred" to (c.getInt(3) == 1),
            "numbers" to mutableListOf<Map<String, String>>()
          )
        }
        @Suppress("UNCHECKED_CAST")
        val numbers = entry["numbers"] as MutableList<Map<String, String>>
        val digits = number.filter { it.isDigit() || it == '+' }
        if (numbers.none { it["number"]!!.filter { ch -> ch.isDigit() || ch == '+' } == digits }) {
          numbers.add(mapOf("number" to number, "label" to label))
        }
      }
    }
    return byContact.values.toList()
  }

  fun contactName(context: Context, number: String): String? {
    if (number.isBlank()) return null
    return try {
      val uri = ContactsContract.PhoneLookup.CONTENT_FILTER_URI.buildUpon()
        .appendPath(number).build()
      context.contentResolver.query(uri, arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null)
        ?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
    } catch (e: SecurityException) {
      null
    }
  }
}
