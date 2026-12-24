package com.mysoftwares.controlcenter.ui

import android.app.Application
import com.mysoftwares.controlcenter.data.Prefs
import com.mysoftwares.controlcenter.data.Settings
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.core.Outcome
import com.mysoftwares.controlcenter.core.Ringer
import com.mysoftwares.controlcenter.core.SettingsPage
import com.mysoftwares.controlcenter.core.VolumeKind
import com.mysoftwares.controlcenter.core.nextRinger
import com.mysoftwares.controlcenter.system.Controls
import com.mysoftwares.controlcenter.system.DeviceMonitor
import com.mysoftwares.controlcenter.system.SystemScreens
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** What a screen can ask for. */
interface Actions {
    fun toggleTorch()
    fun toggleRotation()
    fun cycleRinger()
    fun toggleDnd()
    fun setBrightness(position: Float)
    fun setAutoBrightness(on: Boolean)
    fun setScreenTimeout(ms: Int)
    fun setVolume(kind: VolumeKind, level: Int)
    fun open(page: SettingsPage)
    fun askFor(access: Access)
}

@HiltViewModel
class AppViewModel @Inject constructor(app: Application, private val prefs: Prefs) : AndroidViewModel(app), Actions {
    private val monitor = DeviceMonitor(app)
    private val controls = Controls(app, monitor)
    private val again = MutableStateFlow(0)

    /** The listeners run only while a screen is watching. */
    val state: StateFlow<DeviceState> = combine(monitor.changes(), again) { _, _ -> }
        .map { monitor.read() }
        .flowOn(Dispatchers.Default)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), DeviceState())

    val settings: StateFlow<Settings> = prefs.settings
        .stateIn(viewModelScope, SharingStarted.Eagerly, Settings())

    private val _tab = MutableStateFlow(Tab.HOME)
    val tab = _tab.asStateFlow()

    fun select(tab: Tab) { _tab.value = tab }

    /** Access waiting to be explained to the user before Settings opens. */
    private val _asking = MutableStateFlow<Access?>(null)
    val asking = _asking.asStateFlow()

    private val _messages = Channel<Int>(Channel.CONFLATED)
    val messages = _messages.receiveAsFlow()

    fun refresh() { again.value++ }

    fun change(update: (Settings) -> Settings) { viewModelScope.launch { prefs.update(update) } }

    fun dismissAccess() { _asking.value = null }

    fun allowAccess() {
        val access = _asking.value ?: return
        _asking.value = null
        val app = getApplication<Application>()
        if (!SystemScreens.open(app, SystemScreens.grant(app, access))) _messages.trySend(R.string.no_screen)
    }

    override fun toggleTorch() = report(controls.setTorch(!state.value.torchOn))
    override fun toggleRotation() = report(controls.setRotation(!state.value.rotationOn))
    override fun cycleRinger() = report(controls.setRinger(nextRinger(state.value.ringer, state.value.canChangeDnd)))
    override fun toggleDnd() = report(controls.setDnd(!state.value.dndOn))
    override fun setBrightness(position: Float) = report(controls.setBrightness(position))
    override fun setAutoBrightness(on: Boolean) = report(controls.setAutoBrightness(on))
    override fun setScreenTimeout(ms: Int) = report(controls.setScreenTimeout(ms))
    override fun setVolume(kind: VolumeKind, level: Int) = report(controls.setVolume(kind, level))

    override fun open(page: SettingsPage) {
        if (!SystemScreens.open(getApplication(), SystemScreens.candidates(page))) _messages.trySend(R.string.no_screen)
    }

    override fun askFor(access: Access) { _asking.value = access }

    private fun report(outcome: Outcome) {
        when (outcome) {
            Outcome.Done -> Unit
            is Outcome.Needs -> askFor(outcome.access)
            Outcome.Failed -> _messages.trySend(R.string.failed)
            Outcome.DndElsewhere -> _messages.trySend(R.string.dnd_elsewhere)
        }
        refresh()
    }
}
