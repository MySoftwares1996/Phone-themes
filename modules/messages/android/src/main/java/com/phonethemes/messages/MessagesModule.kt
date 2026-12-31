package com.phonethemes.messages

import android.Manifest
import android.app.Activity
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.provider.MediaStore
import android.provider.Settings
import android.provider.Telephony
import android.speech.RecognizerIntent
import android.telephony.SubscriptionManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** The phone side of the Messages app, for JavaScript. Lists come as JSON. */
class MessagesModule : Module() {
  private val context: Context get() = (appContext.reactContext ?: throw Exceptions.ReactContextLost()).applicationContext
  private val main = Handler(Looper.getMainLooper())
  private var asks: Promise? = null
  private var picks: Promise? = null
  private var speaks: Promise? = null
  private var photo: File? = null

  private val tells = Runnable { MessagesFront.changed() }
  private val watch = object : ContentObserver(main) {
    override fun onChange(self: Boolean, uri: Uri?) {
      if (uri?.authority == ContactsContract.AUTHORITY) Store.forgetPeople()
      // Several rows change for one message.
      main.removeCallbacks(tells)
      main.postDelayed(tells, 120)
    }
  }
  private var watching = false
  private fun watch() {
    if (watching || !isOurs()) return
    watching = true
    runCatching { context.contentResolver.registerContentObserver(Uri.parse("content://mms-sms/"), true, watch) }
    runCatching { context.contentResolver.registerContentObserver(ContactsContract.Contacts.CONTENT_URI, true, watch) }
  }

  /** Who has the role is asked, as in the Phone app: the older question may say no to the message app itself (seen on ColorOS). */
  private fun isOurs() = Build.VERSION.SDK_INT >= 29 && runCatching { context.getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_SMS) }.getOrDefault(false) ||
    Telephony.Sms.getDefaultSmsPackage(context) == context.packageName
  private fun JSONArray.texts() = (0 until length()).map(::getString)

  override fun definition() = ModuleDefinition {
    Name("Messages")
    Events("changed", "open", "front")

    OnCreate { MessagesFront.tell = { name, json -> runCatching { sendEvent(name, mapOf("json" to json)) } } }
    OnDestroy {
      MessagesFront.tell = null
      if (watching) runCatching { context.contentResolver.unregisterContentObserver(watch) }
    }

    /** Whether this is the phone's message app: only then may it read, send and receive. */
    Function("isDefault") { isOurs() }
    Function("front") { if (MessagesFront.shown) "messages" else null }
    Function("open") { asked: String? ->
      val intent = Intent(context, MessagesActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      asked?.let { intent.putExtra(MessagesActivity.THREAD, it.toLong()) }
      context.startActivity(intent)
    }
    /** The launcher's own page for this app, in its settings. */
    Function("openSettings") {
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        context.startActivity(it.setAction(Intent.ACTION_VIEW).putExtra("phonethemes.page", "messages").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
    /** Which chat is on show, 0 for none: that one brings no notification. */
    Function("showing") { thread: Double -> MessagesFront.openChat = thread.toLong(); if (thread > 0) Notes.away(context, thread.toLong()) }

    /** Android's question, which app sends and receives messages. */
    AsyncFunction("askDefaultAsync") { promise: Promise ->
      val activity = appContext.currentActivity
      if (isOurs() || activity == null) return@AsyncFunction promise.resolve(isOurs())
      val question = if (Build.VERSION.SDK_INT >= 29) activity.getSystemService(RoleManager::class.java).takeIf { it.isRoleAvailable(RoleManager.ROLE_SMS) }?.createRequestRoleIntent(RoleManager.ROLE_SMS)
      else Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT).putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, context.packageName)
      if (question == null) return@AsyncFunction promise.resolve(false)
      asks?.resolve(false)
      asks = promise
      activity.startActivityForResult(question, ASK)
    }
    /** Android's list of default apps, to give it to another one, or where the question does not come. */
    Function("openDefaults") {
      val pages = listOf(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS), Intent(Settings.ACTION_SETTINGS))
      pages.any { runCatching { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess }
    }
    /** This app's page: "Allow restricted settings" is in its menu. */
    Function("openAppPage") { context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    /** Android keeps the question back from an app that did not come out of a store (Android 15). */
    Function("mayBeRestricted") {
      Build.VERSION.SDK_INT >= 35 && !isOurs() && runCatching { context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName != "com.android.vending" }.getOrDefault(true)
    }

    AsyncFunction("chatsAsync") { watch(); Store.chats(context).toString() }
    AsyncFunction("messagesAsync") { thread: Double, before: Double, most: Int -> Store.messages(context, thread.toLong(), if (before > 0) before.toLong() else Long.MAX_VALUE / 4, most).toString() }
    AsyncFunction("searchAsync") { words: String -> Store.search(context, words).toString() }
    AsyncFunction("threadAsync") { to: List<String> -> Store.threadOf(context, to).toDouble() }
    AsyncFunction("readAsync") { thread: Double -> Store.read(context, thread.toLong()); Notes.away(context, thread.toLong()) }
    AsyncFunction("deleteAsync") { ids: List<String> -> Store.delete(context, ids) }
    AsyncFunction("deleteChatAsync") { thread: Double -> Notes.away(context, thread.toLong()); Store.deleteChat(context, thread.toLong()) }
    AsyncFunction("tidyAsync") { Store.dropCodes(context) }

    /** {to: [..], text, picture?, sub, together}: the chat it stands in. */
    AsyncFunction("sendAsync") { json: String ->
      val o = JSONObject(json)
      Sending.send(context, o.getJSONArray("to").texts(), o.optString("text"), o.optString("picture").ifEmpty { null }, o.optInt("sub", -1), o.optBoolean("together")).toDouble()
    }
    AsyncFunction("againAsync") { id: String -> Sending.again(context, id) }
    /** A picture message that was only announced. */
    AsyncFunction("fetchAsync") { id: String -> Sending.fetch(context, Store.uriOf(id)) }

    /** {kind: "send" | "remind", at, thread, …} */
    AsyncFunction("planAsync") { json: String -> Sending.plan(context, JSONObject(json)) }
    AsyncFunction("plannedAsync") { thread: Double -> Sending.later(context, thread.toLong()).toString() }
    AsyncFunction("dropPlanAsync") { id: String -> Sending.drop(context, id)?.toString() }

    AsyncFunction("peopleAsync") { JSONArray(Store.people(context).values.map { JSONObject().put("name", it.name).put("number", it.number).put("photo", it.photo ?: JSONObject.NULL).put("star", it.star) }).toString() }
    Function("sims") {
      val list = JSONArray()
      if (context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED) runCatching {
        context.getSystemService(SubscriptionManager::class.java).activeSubscriptionInfoList?.forEach { list.put(JSONObject().put("sub", it.subscriptionId).put("slot", it.simSlotIndex + 1).put("name", it.displayName?.toString().orEmpty())) }
      }
      JSONObject().put("usual", Sending.usualSim()).put("list", list).toString()
    }

    Function("saved") { key: String -> Saved.of(context).getString(key, null) }
    Function("save") { key: String, json: String? -> Saved.of(context).edit().putString(key, json).apply() }
    Function("copy") { text: String -> Notes.copy(context, text) }

    /** "camera" or "photos": the address of the picture, or null. */
    AsyncFunction("pictureAsync") { from: String, promise: Promise ->
      val activity = appContext.currentActivity ?: return@AsyncFunction promise.resolve(null)
      picks?.resolve(null)
      picks = promise
      runCatching {
        if (from == "camera") {
          val file = File(Sending.folder(context), "photo-${System.currentTimeMillis()}.jpg")
          photo = file
          val uri = androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.messagesfiles", file)
          activity.startActivityForResult(Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION), PICK)
        } else {
          photo = null
          val picker = if (Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*") else Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE)
          activity.startActivityForResult(picker, PICK)
        }
      }.onFailure { picks = null; promise.resolve(null) }
    }

    /** Words that are spoken, by the phone's own speech service; null for none. */
    AsyncFunction("speakAsync") { promise: Promise ->
      val activity = appContext.currentActivity ?: return@AsyncFunction promise.resolve(null)
      speaks?.resolve(null)
      speaks = promise
      runCatching {
        activity.startActivityForResult(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM), SPEAK)
      }.onFailure { speaks = null; promise.resolve(null) }
    }

    /** Where the phone is: "latitude,longitude", or null within ten seconds. */
    AsyncFunction("placeAsync") { promise: Promise ->
      val places = context.getSystemService(LocationManager::class.java)
      val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
      if (!fine && context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) return@AsyncFunction promise.resolve(null)
      val way = listOf("fused", LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).firstOrNull { runCatching { places.isProviderEnabled(it) }.getOrDefault(false) } ?: return@AsyncFunction promise.resolve(null)
      var told = false
      fun tell(l: android.location.Location?) {
        if (told) return
        told = true
        promise.resolve(l?.let { "${"%.5f".format(java.util.Locale.US, it.latitude)},${"%.5f".format(java.util.Locale.US, it.longitude)}" })
      }
      val last = runCatching { places.getProviders(true).mapNotNull(places::getLastKnownLocation).maxByOrNull { it.time } }.getOrNull()
      val stop = CancellationSignal()
      main.postDelayed({ if (!told) { stop.cancel(); tell(last) } }, 10_000)
      if (Build.VERSION.SDK_INT >= 30) runCatching { places.getCurrentLocation(way, stop, context.mainExecutor) { tell(it ?: last) } }.onFailure { tell(last) } else tell(last)
    }

    OnActivityResult { _, r ->
      if (r.requestCode == ASK) { asks?.resolve(isOurs()); asks = null; Store.forgetPeople(); MessagesFront.changed() }
      if (r.requestCode == SPEAK) { speaks?.resolve(r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()); speaks = null }
      if (r.requestCode == PICK) {
        val file = photo
        val chosen = if (r.resultCode != Activity.RESULT_OK) null else if (file != null) Uri.fromFile(file).takeIf { file.length() > 0 } else r.data?.data
        // A copy of our own: the right to read the chosen one ends with this screen.
        val own = chosen?.let { if (it.scheme == "file") it.toString() else runCatching {
          val type = context.contentResolver.getType(it) ?: ""
          val copy = File(Sending.folder(context), "chosen-${System.currentTimeMillis()}.${if (type.endsWith("gif")) "gif" else if (type.endsWith("png")) "png" else "jpg"}")
          context.contentResolver.openInputStream(it)!!.use { from -> copy.outputStream().use(from::copyTo) }
          Uri.fromFile(copy).toString()
        }.getOrNull() }
        picks?.resolve(own)
        picks = null
      }
    }
  }

  companion object {
    private const val ASK = 7301
    private const val PICK = 7302
    private const val SPEAK = 7303
  }
}
