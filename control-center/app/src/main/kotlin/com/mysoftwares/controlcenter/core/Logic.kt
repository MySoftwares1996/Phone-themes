package com.mysoftwares.controlcenter.core

import kotlin.math.roundToInt
import kotlin.math.sqrt

/** The screen timeouts offered, shortest first. */
val SCREEN_TIMEOUTS_MS = listOf(15_000, 30_000, 60_000, 120_000, 300_000, 600_000)

/**
 * The slider is squared on its way to the phone, so that the dim end, where the eye notices small
 * steps, gets most of the travel. Never below [min]: 0 can black out some screens.
 */
fun brightnessFromSlider(position: Float, min: Int, max: Int): Int {
    val p = position.coerceIn(0f, 1f)
    return (min + p * p * (max - min)).roundToInt().coerceIn(min, max)
}

fun sliderFromBrightness(value: Int, min: Int, max: Int): Float {
    if (max <= min) return 0f
    return sqrt(((value - min).toFloat() / (max - min)).coerceIn(0f, 1f))
}

/**
 * Ring, then vibrate, then silent, then ring again. Silent is left out until the user has allowed
 * it, so that the button never stops on vibrate.
 */
fun nextRinger(current: Ringer, canSilence: Boolean): Ringer {
    val next = Ringer.entries[(current.ordinal + 1) % Ringer.entries.size]
    return if (next == Ringer.SILENT && !canSilence) Ringer.NORMAL else next
}

fun usedFraction(free: Long, total: Long): Float =
    if (total <= 0) 0f else ((total - free).toFloat() / total).coerceIn(0f, 1f)
