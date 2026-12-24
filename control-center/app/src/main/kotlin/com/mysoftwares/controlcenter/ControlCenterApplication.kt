package com.mysoftwares.controlcenter

import android.app.Application
import com.mysoftwares.controlcenter.system.Channels
import com.mysoftwares.controlcenter.system.RetentionWorker
import dagger.hilt.android.HiltAndroidApp

@HiltAndroidApp
class ControlCenterApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        Channels.create(this)
        RetentionWorker.schedule(this)
    }
}
