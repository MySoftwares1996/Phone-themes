package com.mysoftwares.dialer.diag

import android.content.Context
import android.util.Log
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * A small activity log kept on the phone (never uploaded): call events, button presses and failures, so
 * "it didn't work" can be answered from facts. Shared from Settings > About > Diagnostics.
 */
object AppLog {
    private const val MAX = 120_000
    private val stamp = object : ThreadLocal<SimpleDateFormat>() {
        override fun initialValue() = SimpleDateFormat("MM-dd HH:mm:ss.SSS", Locale.US)
    }
    @Volatile private var dir: File? = null

    fun file(ctx: Context) = File(File(ctx.applicationContext.filesDir, "logs"), "activity.log")

    fun init(ctx: Context) {
        dir = file(ctx).parentFile
    }

    /** Appends one line. Never throws and never blocks the caller for long. */
    fun log(tag: String, msg: String) {
        Log.i("Dialer.$tag", msg)
        val d = dir ?: return
        synchronized(this) {
            runCatching {
                d.mkdirs()
                val f = File(d, "activity.log")
                if (f.length() > MAX) {
                    val keep = f.readText().takeLast(MAX / 2)
                    f.writeText(keep.substringAfter('\n', keep))
                }
                f.appendText("${stamp.get()!!.format(Date())} $tag: ${msg.take(400)}\n")
            }
        }
    }

    fun tail(ctx: Context, lines: Int = 150): String =
        file(ctx).takeIf { it.isFile }?.readLines()?.takeLast(lines)?.joinToString("\n").orEmpty()

    fun clear(ctx: Context) { synchronized(this) { file(ctx).delete() } }
}
