package com.mysoftwares.controlcenter

import com.mysoftwares.controlcenter.core.Ringer
import com.mysoftwares.controlcenter.core.brightnessFromSlider
import com.mysoftwares.controlcenter.core.nextRinger
import com.mysoftwares.controlcenter.core.sliderFromBrightness
import com.mysoftwares.controlcenter.core.usedFraction
import org.junit.Assert.assertEquals
import org.junit.Test

class LogicTest {
    @Test fun brightnessKeepsToThePhonesOwnScale() {
        for (max in listOf(255, 4095, 8191)) {
            assertEquals(1, brightnessFromSlider(0f, 1, max))
            assertEquals(max, brightnessFromSlider(1f, 1, max))
            assertEquals(0.5f, sliderFromBrightness(brightnessFromSlider(0.5f, 1, max), 1, max), 0.01f)
        }
        assertEquals(1, brightnessFromSlider(-3f, 1, 255))
        assertEquals(0f, sliderFromBrightness(40, 40, 40), 0f)
    }

    @Test fun ringerGoesRoundAllThree() {
        assertEquals(Ringer.VIBRATE, nextRinger(Ringer.NORMAL, true))
        assertEquals(Ringer.SILENT, nextRinger(Ringer.VIBRATE, true))
        assertEquals(Ringer.NORMAL, nextRinger(Ringer.SILENT, true))
    }

    @Test fun ringerNeverSticksWithoutAccess() {
        assertEquals(Ringer.VIBRATE, nextRinger(Ringer.NORMAL, false))
        assertEquals(Ringer.NORMAL, nextRinger(Ringer.VIBRATE, false))
    }

    @Test fun storageUse() {
        assertEquals(0.75f, usedFraction(25, 100), 0f)
        assertEquals(0f, usedFraction(0, 0), 0f)
    }
}
