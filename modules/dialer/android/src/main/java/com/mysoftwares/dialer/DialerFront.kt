package com.mysoftwares.dialer

import com.mysoftwares.dialer.bridge.BridgeEvents

/** "dialer", "incall" or null: the dialer screen in front, for JavaScript that all screens share. */
object DialerFront {
    @Volatile var screen: String? = null
        private set

    fun show(name: String) {
        screen = name
        BridgeEvents.emit("front", name)
    }

    fun leave(name: String) {
        if (screen != name) return
        screen = null
        BridgeEvents.emit("front", null)
    }
}
