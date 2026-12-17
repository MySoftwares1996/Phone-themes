package expo.modules.launcherkit

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import moe.shizuku.server.IShizukuService
import rikka.shizuku.Shizuku
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Instant control-centre switches through Shizuku, a free helper app that the user starts once with
 * Wireless debugging. It runs Android's own switch commands (`svc wifi enable` and so on) as the
 * computer-cable (ADB) user, which Android allows and ordinary apps are not allowed. Only the fixed
 * commands below are ever run; nothing is read back except whether they worked.
 */
object ShizukuSwitch {
  private const val TAG = "ShizukuSwitch"
  const val PACKAGE = "moe.shizuku.privileged.api"
  private const val REQUEST_CODE = 4711

  private val worker = Executors.newSingleThreadExecutor()
  private val readers = Executors.newCachedThreadPool()

  /** Switches this can flip, with the commands for on and for off (the first that works wins). */
  private fun commands(kind: String, on: Boolean): List<String>? = when (kind) {
    "wifi" -> if (on) listOf("cmd wifi set-wifi-enabled enabled", "svc wifi enable")
      else listOf("cmd wifi set-wifi-enabled disabled", "svc wifi disable")
    "bluetooth" -> if (on) listOf("cmd bluetooth_manager enable", "svc bluetooth enable")
      else listOf("cmd bluetooth_manager disable", "svc bluetooth disable")
    "mobiledata" -> if (on) listOf("svc data enable", "cmd phone data enable")
      else listOf("svc data disable", "cmd phone data disable")
    "airplane" -> listOf("cmd connectivity airplane-mode ${if (on) "enable" else "disable"}")
    "location" -> listOf(
      "cmd location set-location-enabled ${if (on) "true" else "false"}",
      "settings put secure location_mode ${if (on) 3 else 0}"
    )
    "nfc" -> listOf("svc nfc ${if (on) "enable" else "disable"}")
    "powersave" -> listOf("cmd power set-mode ${if (on) 1 else 0}", "settings put global low_power ${if (on) 1 else 0}")
    "darktheme" -> listOf("cmd uimode night ${if (on) "yes" else "no"}")
    else -> null
  }

  fun supports(kind: String) = commands(kind, true) != null

  fun installed(context: Context): Boolean = try {
    context.packageManager.getPackageInfo(PACKAGE, 0)
    true
  } catch (e: Exception) {
    false
  }

  private fun running(): Boolean = try {
    Shizuku.pingBinder() && !Shizuku.isPreV11()
  } catch (e: Throwable) {
    false
  }

  private fun allowed(): Boolean = try {
    running() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
  } catch (e: Throwable) {
    false
  }

  /** "missing" (not installed), "stopped" (not started), "denied" (this app not allowed yet) or "ready". */
  fun state(context: Context): String = when {
    allowed() -> "ready"
    running() -> "denied"
    installed(context) -> "stopped"
    else -> "missing"
  }

  fun ready() = allowed()

  /** Shows Shizuku's own "allow Phone Themes?" prompt; [done] gets the state afterwards. */
  fun requestPermission(context: Context, done: (String) -> Unit) {
    if (!running()) return done(state(context))
    if (allowed()) return done("ready")
    var answered = false
    val listener = object : Shizuku.OnRequestPermissionResultListener {
      override fun onRequestPermissionResult(requestCode: Int, grantResult: Int) {
        if (requestCode != REQUEST_CODE || answered) return
        answered = true
        Shizuku.removeRequestPermissionResultListener(this)
        done(state(context))
      }
    }
    try {
      Shizuku.addRequestPermissionResultListener(listener)
      Shizuku.requestPermission(REQUEST_CODE)
    } catch (e: Throwable) {
      Log.w(TAG, "Permission request failed", e)
      Shizuku.removeRequestPermissionResultListener(listener)
      if (!answered) {
        answered = true
        done(state(context))
      }
    }
  }

  /** Opens Shizuku (to start it), or its store page when it isn't installed. */
  fun open(context: Context): Boolean {
    val launch = context.packageManager.getLaunchIntentForPackage(PACKAGE)
    val intent = launch ?: Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$PACKAGE")).also {
      if (it.resolveActivity(context.packageManager) == null) {
        it.data = Uri.parse("https://shizuku.rikka.app/download/")
      }
    }
    return try {
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    } catch (e: Exception) {
      false
    }
  }

  /**
   * Turns [kind] on or off off the main thread. [done] gets true once a command worked (exit 0 with no
   * error printed) and, where the phone can say, the switch really is in the new position.
   */
  fun set(context: Context, kind: String, on: Boolean, read: () -> Boolean?, done: (Boolean) -> Unit) {
    val list = commands(kind, on)
    if (list == null || !allowed()) return done(false)
    worker.execute {
      val started = SystemClock.uptimeMillis()
      var ok = false
      for (cmd in list) {
        if (run(cmd)) {
          ok = true
          break
        }
      }
      if (ok) {
        // Wi-Fi and Bluetooth take a moment to finish; wait for the real state (2.5 s at most).
        while (SystemClock.uptimeMillis() - started < 2500) {
          val now = try { read() } catch (e: Exception) { null }
          if (now == null || now == on) break
          Thread.sleep(80)
        }
      }
      Log.i(TAG, "$kind -> $on: ${if (ok) "done" else "failed"} in ${SystemClock.uptimeMillis() - started} ms")
      done(ok)
    }
  }

  /** Runs one command as the ADB user; true when it exits 0 without printing an error. */
  private fun run(cmd: String): Boolean = try {
    val service = IShizukuService.Stub.asInterface(Shizuku.getBinder())
    val process = service.newProcess(arrayOf("sh", "-c", cmd), null, null)
    // Both outputs are read on a helper thread (and closed), so a command that prints a lot can't stall.
    val out = ParcelFileDescriptor.AutoCloseInputStream(process.inputStream)
    val err = ParcelFileDescriptor.AutoCloseInputStream(process.errorStream)
    val text = readers.submit<String> {
      val a = out.use { it.bufferedReader().readText() }
      val b = err.use { it.bufferedReader().readText() }
      (a + "\n" + b).trim()
    }
    val finished = process.waitForTimeout(4000, TimeUnit.MILLISECONDS.name)
    if (!finished) process.destroy()
    val output = try { text.get(1, TimeUnit.SECONDS) } catch (e: Exception) {
      runCatching { out.close() }
      runCatching { err.close() }
      ""
    }
    val code = if (finished) process.exitValue() else -1
    val failed = code != 0 || Regex("(?i)(exception|error|unknown|not found|usage:|can't find)").containsMatchIn(output)
    if (failed) Log.w(TAG, "`$cmd` -> $code ${output.take(200)}")
    !failed
  } catch (e: Throwable) {
    Log.w(TAG, "`$cmd` failed", e)
    false
  }
}
