package expo.modules.launcherkit

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.sun.security.x509.AlgorithmId
import android.sun.security.x509.CertificateAlgorithmId
import android.sun.security.x509.CertificateIssuerName
import android.sun.security.x509.CertificateSerialNumber
import android.sun.security.x509.CertificateSubjectName
import android.sun.security.x509.CertificateValidity
import android.sun.security.x509.CertificateVersion
import android.sun.security.x509.CertificateX509Key
import android.sun.security.x509.X500Name
import android.sun.security.x509.X509CertImpl
import android.sun.security.x509.X509CertInfo
import android.util.Log
import io.github.muntashirakon.adb.AbsAdbConnectionManager
import io.github.muntashirakon.adb.android.AdbMdns
import java.security.KeyPairGenerator
import java.security.PrivateKey
import java.security.cert.Certificate
import java.util.Date
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Gives Bank mode its one permission from the phone itself, with no computer: the app pairs with the phone's own
 * Wireless debugging (the person types Android's six-digit code into a notification), runs one command there, and
 * switches Wireless debugging off again. The key made for it lives in memory only and is thrown away afterwards.
 */
object BankSetup {
  private const val TAG = "PhoneThemes"
  private const val CHANNEL = "bank_setup"
  private const val ID = 4801
  const val CODE = "code"
  private val running = AtomicBoolean(false)

  /** "done" (already set up), "started", "developer" (Developer options first), "notifications" or "unsupported". */
  fun start(context: Context): String {
    if (BankPause.allowed(context)) return "done"
    if (Build.VERSION.SDK_INT < 30) return "unsupported"
    val notes = context.getSystemService(NotificationManager::class.java)
    if (!notes.areNotificationsEnabled()) return "notifications"
    if (Settings.Global.getInt(context.contentResolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 0) {
      open(context, Settings.ACTION_DEVICE_INFO_SETTINGS)
      return "developer"
    }
    // Off while this is done, so that a swipe from the top opens Android's own panel over its Settings, where the
    // code is typed. It comes back by itself once the permission is there.
    BankPause.off(context)
    ask(context, "Turn on Wireless debugging, tap “Pair device with pairing code”, then type that code here.")
    open(context, Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)
    return "started"
  }

  private fun open(context: Context, page: String) {
    runCatching { context.startActivity(Intent(page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
  }

  private fun say(context: Context, text: String, reply: Notification.Action? = null) {
    val notes = context.getSystemService(NotificationManager::class.java)
    notes.createNotificationChannel(NotificationChannel(CHANNEL, "Bank mode setup", NotificationManager.IMPORTANCE_HIGH))
    val note = Notification.Builder(context, CHANNEL)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle("Automatic Bank mode")
      .setContentText(text)
      .setStyle(Notification.BigTextStyle().bigText(text))
    if (reply != null) note.addAction(reply)
    notes.notify(ID, note.build())
  }

  private fun ask(context: Context, text: String) {
    val intent = PendingIntent.getBroadcast(
      context, ID, Intent(context, BankSetupReceiver::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0),
    )
    val action = Notification.Action.Builder(null, "Enter code", intent)
      .addRemoteInput(RemoteInput.Builder(CODE).setLabel("6-digit code").build())
      .build()
    say(context, text, action)
  }

  /** The code was typed. */
  fun pair(context: Context, code: String) {
    if (!running.compareAndSet(false, true)) return
    say(context, "Working…")
    Thread {
      try {
        work(context, code)
      } catch (e: Throwable) {
        Log.w(TAG, "Bank setup failed: ${e.javaClass.simpleName}: ${e.message}")
        ask(context, "That did not work. Open a new pairing code and type it here.")
      } finally {
        running.set(false)
      }
    }.start()
  }

  /** The port Android's Wireless debugging offers for [service] just now, or -1. */
  private fun portOf(context: Context, service: String): Int {
    val found = CountDownLatch(1)
    val port = AtomicInteger(-1)
    val search = AdbMdns(context, service) { _, at ->
      if (at > 0) {
        port.set(at)
        found.countDown()
      }
    }
    search.start()
    try {
      found.await(10, TimeUnit.SECONDS)
    } finally {
      search.stop()
    }
    return port.get()
  }

  private fun work(context: Context, code: String) {
    val pairing = portOf(context, AdbMdns.SERVICE_TYPE_TLS_PAIRING)
    if (pairing < 0) return ask(context, "Keep the pairing code window open (Wi-Fi on), then type the code here.")
    val adb = Adb()
    try {
      if (!adb.pair("127.0.0.1", pairing, code)) return ask(context, "The code was not accepted. Open a new one and type it here.")
      // The phone talking to itself: 127.0.0.1, never out on the Wi-Fi.
      adb.connect("127.0.0.1", portOf(context, AdbMdns.SERVICE_TYPE_TLS_CONNECT))
      val answer = StringBuilder()
      val stream = adb.openStream("shell:pm grant ${context.packageName} android.permission.WRITE_SECURE_SETTINGS 2>&1")
      // The stream ends by closing, which may be reported as an error: what was read by then is the answer.
      runCatching {
        val input = stream.openInputStream()
        val bytes = ByteArray(1024)
        while (answer.length < 4000) {
          val n = input.read(bytes)
          if (n < 0) break
          answer.append(String(bytes, 0, n))
        }
      }
      var tries = 0
      while (!BankPause.allowed(context) && tries++ < 10) Thread.sleep(200)
      if (!BankPause.allowed(context)) {
        Log.w(TAG, "Bank setup: not granted: ${answer.take(300)}")
        return ask(context, "Android refused. In Developer options turn on “Disable permission monitoring”, then open a new code and type it here.")
      }
      // Nothing more is needed from Wireless debugging.
      runCatching { Settings.Global.putInt(context.contentResolver, "adb_wifi_enabled", 0) }
      Handler(Looper.getMainLooper()).post { BankPause.resume(context) }
      say(context, "Done. Bank mode now works by itself. You can turn Developer options off.")
    } finally {
      runCatching { adb.close() }
    }
  }

  private class Adb : AbsAdbConnectionManager() {
    private val key: PrivateKey
    private val certificate: Certificate

    init {
      api = Build.VERSION.SDK_INT
      val pair = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
      key = pair.private
      val name = X500Name("CN=Phone Themes")
      val now = System.currentTimeMillis()
      val info = X509CertInfo()
      info.set("version", CertificateVersion(2))
      info.set("serialNumber", CertificateSerialNumber((now and 0x7fffffffL).toInt()))
      info.set("algorithmID", CertificateAlgorithmId(AlgorithmId.get("SHA512withRSA")))
      info.set("subject", CertificateSubjectName(name))
      info.set("key", CertificateX509Key(pair.public))
      info.set("validity", CertificateValidity(Date(now - 60_000), Date(now + 86_400_000)))
      info.set("issuer", CertificateIssuerName(name))
      certificate = X509CertImpl(info).apply { sign(key, "SHA512withRSA") }
    }

    override fun getPrivateKey() = key
    override fun getCertificate() = certificate
    override fun getDeviceName() = "Phone Themes"
  }
}

/** The six-digit code, typed into the setup notification. */
class BankSetupReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val code = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(BankSetup.CODE)?.toString()?.trim().orEmpty()
    BankSetup.pair(context.applicationContext, code)
  }
}
