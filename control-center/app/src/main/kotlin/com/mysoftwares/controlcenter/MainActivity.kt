package com.mysoftwares.controlcenter

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import com.mysoftwares.controlcenter.ui.AppViewModel
import com.mysoftwares.controlcenter.ui.ControlCenterApp
import com.mysoftwares.controlcenter.ui.NotificationsViewModel
import com.mysoftwares.controlcenter.ui.RemindersViewModel
import com.mysoftwares.controlcenter.ui.Tab
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private val model: AppViewModel by viewModels()
    private val notifications: NotificationsViewModel by viewModels()
    private val reminders: RemindersViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) show(intent)
        setContent { ControlCenterApp(model, notifications, reminders) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        show(intent)
    }

    override fun onResume() {
        super.onResume()
        // The user may be coming back from a Settings page; nothing announces those changes.
        model.refresh()
        notifications.refresh()
        reminders.refresh()
    }

    /** A tap on one of our own notifications says which tab to open. */
    private fun show(intent: Intent?) {
        val name = intent?.getStringExtra(TAB) ?: return
        Tab.entries.firstOrNull { it.name == name }?.let(model::select)
    }

    companion object {
        const val TAB = "tab"
    }
}
