package com.mysoftwares.dialer.diag

import android.view.Choreographer

/**
 * Notes in the activity log whenever the screen could not draw for a noticeable time, so "it feels slow"
 * can be matched to a moment. Costs one callback per frame while the app is on screen.
 */
object StallWatch {
    private var last = 0L
    private var running = false
    private val callback = object : Choreographer.FrameCallback {
        override fun doFrame(frameTimeNanos: Long) {
            if (!running) return
            if (last != 0L) {
                val gapMs = (frameTimeNanos - last) / 1_000_000
                if (gapMs > 250) AppLog.log("perf", "screen stalled for ${gapMs}ms (UI thread busy)")
            }
            last = frameTimeNanos
            Choreographer.getInstance().postFrameCallback(this)
        }
    }

    fun start() {
        if (running) return
        running = true
        last = 0L
        Choreographer.getInstance().postFrameCallback(callback)
    }

    fun stop() {
        running = false
    }
}
