package com.mysoftwares.dialer.data

import android.content.Context
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * A community list of spam numbers, downloaded as one text file (about once a day) and checked on the phone.
 * Only the file is fetched: no number from this phone is ever sent anywhere. Entries are numbers or prefixes
 * ending in *, see spam-list/spam.txt in the repo.
 */
object SpamList {
    const val URL_TEXT = "https://raw.githubusercontent.com/MySoftwares1996/Dialer/claude/dazzling-meitner-6m9ik5/spam-list/spam.txt"
    private const val MAX_BYTES = 2_000_000
    private const val DAY = 24L * 60 * 60 * 1000

    private class Parsed(val exact: Set<String>, val prefixes: List<String>)

    @Volatile private var parsed: Parsed? = null
    @Volatile private var fetching = false

    /** Digits only, without the Indian country code or trunk 0, so every way of writing a number compares equal. */
    internal fun key(raw: String): String {
        val d = raw.filter { it.isDigit() }
        return when {
            d.length == 12 && d.startsWith("91") -> d.substring(2)
            d.length == 14 && d.startsWith("0091") -> d.substring(4)
            d.length == 11 && d.startsWith("0") -> d.substring(1)
            else -> d
        }
    }

    internal fun parse(text: String): Pair<Set<String>, List<String>> {
        val exact = HashSet<String>()
        val prefixes = ArrayList<String>()
        text.lineSequence().map { it.trim() }.filter { it.isNotEmpty() && !it.startsWith("#") }.take(200_000).forEach { line ->
            if (line.endsWith("*")) key(line).takeIf { it.length >= 3 }?.let { prefixes += it }
            else key(line).takeIf { it.length >= 5 }?.let { exact += it }
        }
        return exact to prefixes
    }

    private fun file(ctx: Context) = File(ctx.filesDir, "spam_list.txt")

    private fun load(ctx: Context): Parsed {
        parsed?.let { return it }
        val f = file(ctx)
        val (e, p) = if (f.isFile) runCatching { parse(f.readText()) }.getOrDefault(emptySet<String>() to emptyList()) else emptySet<String>() to emptyList()
        return Parsed(e, p).also { parsed = it }
    }

    fun contains(ctx: Context, number: String?): Boolean {
        val k = key(number.orEmpty())
        if (k.length < 5) return false
        val l = load(ctx)
        return k in l.exact || l.prefixes.any { k.startsWith(it) }
    }

    /** Downloads the list in the background if the copy is older than a day. Safe to call often. */
    fun refreshIfStale(ctx: Context) {
        val app = ctx.applicationContext
        val f = file(app)
        if (fetching || (f.isFile && System.currentTimeMillis() - f.lastModified() < DAY)) return
        fetching = true
        Thread {
            try {
                val c = URL(URL_TEXT).openConnection() as HttpURLConnection
                c.connectTimeout = 10_000
                c.readTimeout = 15_000
                try {
                    if (c.responseCode == 200) {
                        val bytes = c.inputStream.use { ins ->
                            val out = java.io.ByteArrayOutputStream()
                            val buf = ByteArray(8192)
                            while (out.size() <= MAX_BYTES) {
                                val n = ins.read(buf)
                                if (n < 0) break
                                out.write(buf, 0, n)
                            }
                            out.toByteArray()
                        }
                        if (bytes.size <= MAX_BYTES) {
                            val text = String(bytes, Charsets.UTF_8)
                            parse(text) // a broken file must not replace a good one
                            val tmp = File(app.filesDir, "spam_list.tmp")
                            tmp.writeText(text)
                            if (tmp.renameTo(f)) parsed = null else tmp.delete()
                        }
                    } else if (f.isFile) f.setLastModified(System.currentTimeMillis())
                } finally {
                    c.disconnect()
                }
            } catch (_: Exception) {
                // Offline or blocked: the cached copy keeps working and the next call tries again.
            } finally {
                fetching = false
            }
        }.start()
    }
}
