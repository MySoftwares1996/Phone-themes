package com.mysoftwares.dialer

import android.telephony.PhoneNumberUtils
import java.util.Locale

object DialUtils {
    private fun letterToDigit(c: Char): Char? = when (c) {
        in 'a'..'c' -> '2'
        in 'd'..'f' -> '3'
        in 'g'..'i' -> '4'
        in 'j'..'l' -> '5'
        in 'm'..'o' -> '6'
        in 'p'..'s' -> '7'
        in 't'..'v' -> '8'
        in 'w'..'z' -> '9'
        else -> null
    }

    /** "Ann Lee" -> "2665533" so a keypad query can be matched against names (T9). */
    fun nameToT9(name: String): String =
        name.lowercase().mapNotNull { if (it.isDigit()) it else letterToDigit(it) }.joinToString("")

    fun digitsOnly(s: String): String = s.filter { it.isDigit() || it == '+' }

    /** True when the typed digits match the number, or the T9 form of the name. */
    fun matches(query: String, name: String, number: String): Boolean {
        val q = digitsOnly(query)
        if (q.isEmpty()) return false
        return digitsOnly(number).contains(q) || nameToT9(name).contains(q)
    }

    fun isBlankNumber(n: String) = digitsOnly(n).isEmpty()

    /** Locale-aware comparison (handles country codes / trunk prefixes); blank numbers never match. */
    fun sameNumber(a: String, b: String): Boolean =
        !isBlankNumber(a) && !isBlankNumber(b) && PhoneNumberUtils.compare(a, b)

    fun format(number: String): String =
        PhoneNumberUtils.formatNumber(number, Locale.getDefault().country) ?: number
}
