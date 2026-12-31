package com.phonethemes.messages

/** A code to log in or pay with, out of a message's words: the same rules as the app's src/controlcenter/code.ts, and a few more words. */
object Codes {
  private val WORDS = Regex("(?i)\\b(otp|passcode|one[- ]?time[- ](password|passcode|code|pin)|(verification|security|login|confirmation) code|is your [^.\\n]{0,40}code|code is|code:)|ఓటీపీ|ओटीपी")
  private val NUMBER = Regex("(?<![\\d.,])(\\d{3}[- ]\\d{3}|\\d{4,8})(?!\\d|[.,]\\d)")
  /** Not the money it is for, nor the end of a card's or a phone's number. */
  private val NOT_IT = Regex("(?i)(rs\\.?|inr|₹|\\$|€|£|x+|\\*+|ending( with| in)?|a/c( no\\.?)?|card|account|call|dial)\\s*[:.-]?\\s*$")

  fun find(text: String): String? {
    val word = WORDS.find(text)?.range?.first ?: return null
    return NUMBER.findAll(text).filter { !NOT_IT.containsMatchIn(text.substring(0, it.range.first)) }.minByOrNull { kotlin.math.abs(it.range.first - word) }?.value?.filter(Char::isDigit)
  }
}
