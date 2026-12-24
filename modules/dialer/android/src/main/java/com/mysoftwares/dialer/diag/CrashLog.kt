package com.mysoftwares.dialer.diag

import android.content.Context
import android.os.Build
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** Keeps the last crash on disk so the user can share it (nothing is ever uploaded automatically). */
object CrashLog {
    fun file(ctx: Context) = File(File(ctx.filesDir, "logs"), "crash.log")

    @Volatile private var installed = false

    /** Turns on the activity log and crash report. Safe to call from every entry point. */
    @Synchronized
    fun install(ctx: Context) {
        AppLog.init(ctx.applicationContext)
        if (installed) return
        installed = true
        val app = ctx.applicationContext
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, e ->
            runCatching {
                val f = file(app)
                f.parentFile?.mkdirs()
                f.writeText(
                    format(
                        versionOf(app), Build.VERSION.SDK_INT, "${Build.MANUFACTURER} ${Build.MODEL}",
                        System.currentTimeMillis(), thread.name, e,
                    )
                )
            }
            previous?.uncaughtException(thread, e)
        }
    }

    fun versionOf(ctx: Context): String =
        runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName }.getOrNull() ?: ""

    fun last(ctx: Context): String? = file(ctx).takeIf { it.isFile && it.length() > 0 }?.readText()

    fun clear(ctx: Context) { file(ctx).delete() }

    /** Pure so it can be unit-tested. */
    fun format(version: String, sdk: Int, device: String, timeMs: Long, thread: String, e: Throwable): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm:ss 'UTC'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
        val trace = StringWriter().also { e.printStackTrace(PrintWriter(it)) }.toString()
        return "Dialer $version | Android API $sdk | $device\n" +
            "${fmt.format(Date(timeMs))} | thread: $thread\n\n$trace"
    }
}
