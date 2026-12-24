package com.mysoftwares.controlcenter

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import com.mysoftwares.controlcenter.ui.AppViewModel
import com.mysoftwares.controlcenter.ui.ControlCenterApp

class MainActivity : ComponentActivity() {
    private val model: AppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { ControlCenterApp(model) }
    }

    override fun onResume() {
        super.onResume()
        // The user may be coming back from a Settings page; nothing announces those changes.
        model.refresh()
    }
}
