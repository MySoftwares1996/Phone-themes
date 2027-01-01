package com.mysoftwares.dialer.bridge

import android.content.Context
import com.mysoftwares.dialer.DialerFront
import com.mysoftwares.dialer.call.DigestWorker
import com.mysoftwares.dialer.diag.CrashLog
import com.mysoftwares.dialer.recording.RecordingRetention
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.BaseAsyncFunctionComponent
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.Promise as ExpoPromise

/**
 * The native module "Dialer" for JavaScript. The work is in [DialerBridge]; this only connects it to Expo.
 */
class DialerModule : Module() {
    private val context: Context
        get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

    private var made: DialerBridge? = null
    private val bridge: DialerBridge
        get() = made ?: DialerBridge(context.applicationContext) { appContext.currentActivity }.also { made = it }

    private fun ExpoPromise.bridged(): Promise {
        val to = this
        return object : Promise {
            override fun resolve(value: Any?) = to.resolve(value)
            override fun reject(code: String, message: String?, cause: Throwable?) = to.reject(code, message, cause)
        }
    }

    /**
     * What is asked or ordered in a call goes straight to the main thread, where Telecom's calls live. All other functions of all
     * modules wait for each other in one line: a call was answered minutes after the slide, as the app's log was being read there.
     */
    private fun BaseAsyncFunctionComponent.inCall() { runOnQueue(Queues.MAIN) }

    override fun definition() = ModuleDefinition {
        Name("Dialer")

        // This build's Dialer screens survive being paused out of order; JavaScript opens them only then.
        Constant("safePause") { true }
        Events("callState", "callAudio", "callEnded", "recording", "dataChanged", "newIntent", "front")

        OnCreate {
            val ctx = context.applicationContext
            CrashLog.install(ctx)
            BridgeEvents.attach { name, json -> sendEvent(name, mapOf("json" to json)) }
            // The phone app needs Android 10 (the default-phone-app role).
            if (android.os.Build.VERSION.SDK_INT >= 29) runCatching { DigestWorker.schedule(ctx) }
            Thread { runCatching { RecordingRetention.purge(ctx) } }.start()
        }
        OnDestroy { made?.close(); made = null }
        OnActivityResult { _, payload -> made?.onActivityResult(payload.requestCode, payload.resultCode, payload.data) }
        OnActivityEntersForeground { made?.onResume() }

        /** The dialer screen in front, or null. */
        Function("front") { DialerFront.screen }
        Function("open") {
            context.startActivity(
                android.content.Intent(context, com.mysoftwares.dialer.DialerActivity::class.java)
                    .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        }

        /** The missed calls are on the screen: nothing tells of them any more. */
        Function("missedSeen") { com.mysoftwares.dialer.call.MissedCallNotifier.seen(context); Unit }
        AsyncFunction("getRecents") { promise: ExpoPromise -> bridge.getRecents(promise.bridged()) }
        AsyncFunction("getContacts") { promise: ExpoPromise -> bridge.getContacts(promise.bridged()) }
        AsyncFunction("getContactFull") { contactId: Double, promise: ExpoPromise -> bridge.getContactFull(contactId, promise.bridged()) }
        AsyncFunction("getContactApps") { contactId: Double, promise: ExpoPromise -> bridge.getContactApps(contactId, promise.bridged()) }
        AsyncFunction("openContactAction") { dataId: Double, mime: String, promise: ExpoPromise -> bridge.openContactAction(dataId, mime, promise.bridged()) }
        AsyncFunction("getContactAccounts") { promise: ExpoPromise -> bridge.getContactAccounts(promise.bridged()) }
        AsyncFunction("saveContact") { formJson: String, promise: ExpoPromise -> bridge.saveContact(formJson, promise.bridged()) }
        AsyncFunction("linkContacts") { idsJson: String, promise: ExpoPromise -> bridge.linkContacts(idsJson, promise.bridged()) }
        AsyncFunction("deleteContact") { contactId: Double, promise: ExpoPromise -> bridge.deleteContact(contactId, promise.bridged()) }
        AsyncFunction("pickPhoto") { promise: ExpoPromise -> bridge.pickPhoto(promise.bridged()) }
        AsyncFunction("saveBackupFile") { name: String, text: String, promise: ExpoPromise -> bridge.saveBackupFile(name, text, promise.bridged()) }
        AsyncFunction("openBackupFile") { promise: ExpoPromise -> bridge.openBackupFile(promise.bridged()) }
        AsyncFunction("pickRingtone") { current: String?, promise: ExpoPromise -> bridge.pickRingtone(current, promise.bridged()) }
        AsyncFunction("startWatchingData") { promise: ExpoPromise -> bridge.startWatchingData(promise.bridged()) }
        AsyncFunction("getSims") { promise: ExpoPromise -> bridge.getSims(promise.bridged()) }
        AsyncFunction("placeCall") { number: String, simId: String?, promise: ExpoPromise -> bridge.placeCall(number, simId, promise.bridged()) }
        AsyncFunction("placeVoicemail") { promise: ExpoPromise -> bridge.placeVoicemail(promise.bridged()) }
        AsyncFunction("isEmergencyNumber") { number: String, promise: ExpoPromise -> bridge.isEmergencyNumber(number, promise.bridged()) }
        AsyncFunction("getCallState") { promise: ExpoPromise -> bridge.getCallState(promise.bridged()) }.inCall()
        AsyncFunction("getCallAudio") { promise: ExpoPromise -> bridge.getCallAudio(promise.bridged()) }.inCall()
        AsyncFunction("getEnded") { promise: ExpoPromise -> bridge.getEnded(promise.bridged()) }.inCall()
        AsyncFunction("answer") { promise: ExpoPromise -> bridge.answer(promise.bridged()) }.inCall()
        AsyncFunction("hangUp") { promise: ExpoPromise -> bridge.hangUp(promise.bridged()) }.inCall()
        AsyncFunction("rejectWithMessage") { text: String, promise: ExpoPromise -> bridge.rejectWithMessage(text, promise.bridged()) }.inCall()
        AsyncFunction("toggleHold") { promise: ExpoPromise -> bridge.toggleHold(promise.bridged()) }.inCall()
        AsyncFunction("merge") { promise: ExpoPromise -> bridge.merge(promise.bridged()) }.inCall()
        AsyncFunction("swap") { promise: ExpoPromise -> bridge.swap(promise.bridged()) }.inCall()
        AsyncFunction("setMuted") { muted: Boolean, promise: ExpoPromise -> bridge.setMuted(muted, promise.bridged()) }.inCall()
        AsyncFunction("setRoute") { route: Int, promise: ExpoPromise -> bridge.setRoute(route, promise.bridged()) }.inCall()
        AsyncFunction("sendDtmf") { digit: String, promise: ExpoPromise -> bridge.sendDtmf(digit, promise.bridged()) }.inCall()
        AsyncFunction("splitParticipant") { key: Int, promise: ExpoPromise -> bridge.splitParticipant(key, promise.bridged()) }.inCall()
        AsyncFunction("dropParticipant") { key: Int, promise: ExpoPromise -> bridge.dropParticipant(key, promise.bridged()) }.inCall()
        AsyncFunction("authenticate") { title: String, promise: ExpoPromise -> bridge.authenticate(title, promise.bridged()) }
        AsyncFunction("clearEnded") { promise: ExpoPromise -> bridge.clearEnded(promise.bridged()) }.inCall()
        AsyncFunction("startRecording") { label: String, promise: ExpoPromise -> bridge.startRecording(label, promise.bridged()) }
        AsyncFunction("stopRecording") { promise: ExpoPromise -> bridge.stopRecording(promise.bridged()) }
        AsyncFunction("isRecording") { promise: ExpoPromise -> bridge.isRecording(promise.bridged()) }.inCall()
        AsyncFunction("openInCall") { promise: ExpoPromise -> bridge.openInCall(promise.bridged()) }.inCall()
        AsyncFunction("openKeypad") { promise: ExpoPromise -> bridge.openKeypad(promise.bridged()) }.inCall()
        AsyncFunction("closeInCall") { promise: ExpoPromise -> bridge.closeInCall(promise.bridged()) }.inCall()
        AsyncFunction("isDefaultDialer") { promise: ExpoPromise -> bridge.isDefaultDialer(promise.bridged()) }
        AsyncFunction("requestDefaultDialer") { promise: ExpoPromise -> bridge.requestDefaultDialer(promise.bridged()) }
        AsyncFunction("sendSms") { number: String, promise: ExpoPromise -> bridge.sendSms(number, promise.bridged()) }
        AsyncFunction("setStarred") { contactId: Double, on: Boolean, promise: ExpoPromise -> bridge.setStarred(contactId, on, promise.bridged()) }
        AsyncFunction("deleteCallLog") { idsJson: String, promise: ExpoPromise -> bridge.deleteCallLog(idsJson, promise.bridged()) }
        AsyncFunction("shareText") { text: String, promise: ExpoPromise -> bridge.shareText(text, promise.bridged()) }
        AsyncFunction("shareCsv") { csv: String, promise: ExpoPromise -> bridge.shareCsv(csv, promise.bridged()) }
        AsyncFunction("openSoundSettings") { promise: ExpoPromise -> bridge.openSoundSettings(promise.bridged()) }
        AsyncFunction("openSystemScreen") { kind: String, promise: ExpoPromise -> bridge.openSystemScreen(kind, promise.bridged()) }
        AsyncFunction("openAppSettings") { promise: ExpoPromise -> bridge.openAppSettings(promise.bridged()) }
        AsyncFunction("openUrl") { url: String, promise: ExpoPromise -> bridge.openUrl(url, promise.bridged()) }
        AsyncFunction("playTone") { digit: String, promise: ExpoPromise -> bridge.playTone(digit, promise.bridged()) }
        AsyncFunction("copyText") { text: String, promise: ExpoPromise -> bridge.copyText(text, promise.bridged()) }
        AsyncFunction("readClipboard") { promise: ExpoPromise -> bridge.readClipboard(promise.bridged()) }
        AsyncFunction("isLocked") { promise: ExpoPromise -> bridge.isLocked(promise.bridged()) }
        AsyncFunction("remindLater") { number: String, name: String?, minutes: Double, promise: ExpoPromise -> bridge.remindLater(number, name, minutes, promise.bridged()) }
        AsyncFunction("haptic") { promise: ExpoPromise -> bridge.haptic(promise.bridged()) }
        AsyncFunction("vibrate") { ms: Int, promise: ExpoPromise -> bridge.vibrate(ms, promise.bridged()) }
        AsyncFunction("canBlockNumbers") { promise: ExpoPromise -> bridge.canBlockNumbers(promise.bridged()) }
        AsyncFunction("getBlocked") { promise: ExpoPromise -> bridge.getBlocked(promise.bridged()) }
        AsyncFunction("blockNumber") { number: String, promise: ExpoPromise -> bridge.blockNumber(number, promise.bridged()) }
        AsyncFunction("unblockNumber") { number: String, promise: ExpoPromise -> bridge.unblockNumber(number, promise.bridged()) }
        AsyncFunction("spamNumbers") { numbersJson: String, promise: ExpoPromise -> bridge.spamNumbers(numbersJson, promise.bridged()) }
        AsyncFunction("getPrefs") { promise: ExpoPromise -> bridge.getPrefs(promise.bridged()) }
        AsyncFunction("setBoolPref") { key: String, value: Boolean, promise: ExpoPromise -> bridge.setBoolPref(key, value, promise.bridged()) }
        AsyncFunction("setIntPref") { key: String, value: Int, promise: ExpoPromise -> bridge.setIntPref(key, value, promise.bridged()) }
        AsyncFunction("setStringPref") { key: String, value: String?, promise: ExpoPromise -> bridge.setStringPref(key, value, promise.bridged()) }
        AsyncFunction("getRecordings") { promise: ExpoPromise -> bridge.getRecordings(promise.bridged()) }
        AsyncFunction("deleteRecording") { name: String, promise: ExpoPromise -> bridge.deleteRecording(name, promise.bridged()) }
        AsyncFunction("openRecording") { name: String, shareIt: Boolean, promise: ExpoPromise -> bridge.openRecording(name, shareIt, promise.bridged()) }
        AsyncFunction("purgeRecordings") { promise: ExpoPromise -> bridge.purgeRecordings(promise.bridged()) }
        AsyncFunction("getVersionInfo") { promise: ExpoPromise -> bridge.getVersionInfo(promise.bridged()) }
        AsyncFunction("appLog") { tag: String, msg: String, promise: ExpoPromise -> bridge.appLog(tag, msg, promise.bridged()) }
        AsyncFunction("getAppLog") { promise: ExpoPromise -> bridge.getAppLog(promise.bridged()) }
        AsyncFunction("clearAppLog") { promise: ExpoPromise -> bridge.clearAppLog(promise.bridged()) }
        AsyncFunction("shareAppLog") { promise: ExpoPromise -> bridge.shareAppLog(promise.bridged()) }
        AsyncFunction("getLastCrash") { promise: ExpoPromise -> bridge.getLastCrash(promise.bridged()) }
        AsyncFunction("clearCrash") { promise: ExpoPromise -> bridge.clearCrash(promise.bridged()) }
        AsyncFunction("shareCrash") { promise: ExpoPromise -> bridge.shareCrash(promise.bridged()) }
        AsyncFunction("hasPermission") { permission: String, promise: ExpoPromise -> bridge.hasPermission(permission, promise.bridged()) }
    }
}
