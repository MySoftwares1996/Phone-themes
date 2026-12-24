package com.mysoftwares.dialer.data

/**
 * Recognises promotional calls from the number alone, so it works offline and sends nothing anywhere.
 * India's regulator (TRAI) makes every telemarketer call from a 140-series number, so those are certain.
 * (1600-series numbers are banks and services sending real alerts, and are deliberately not touched.)
 * The same rule is in src/logic/spam.ts for the labels in the app.
 */
object SpamFilter {
    enum class Kind { NONE, PROMO, REPORTED }

    /** The number as 10 national digits when it is an Indian one, else null. */
    internal fun indian(number: String?): String? {
        val d = number.orEmpty().filter { it.isDigit() }
        val n = when {
            d.length == 12 && d.startsWith("91") -> d.substring(2)
            d.length == 14 && d.startsWith("0091") -> d.substring(4)
            d.length == 11 && d.startsWith("0") -> d.substring(1)
            d.length == 10 -> d
            else -> return null
        }
        return n
    }

    fun kindOf(number: String?): Kind {
        val n = indian(number) ?: return Kind.NONE
        return if (n.startsWith("140")) Kind.PROMO else Kind.NONE
    }
}

/** The full check: the 140-series rule, then (if enabled) the downloaded community list. */
fun SpamFilter.classify(ctx: android.content.Context, number: String?): SpamFilter.Kind {
    kindOf(number).let { if (it != SpamFilter.Kind.NONE) return it }
    return if (AppPrefs.communitySpam(ctx) && SpamList.contains(ctx, number)) SpamFilter.Kind.REPORTED else SpamFilter.Kind.NONE
}
