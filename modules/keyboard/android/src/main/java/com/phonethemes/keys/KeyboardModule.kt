package com.phonethemes.keys

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File

/** The keyboard, for its page in Settings. */
class KeyboardModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext).applicationContext
  private val saved get() = context.getSharedPreferences(Options.NAME, Context.MODE_PRIVATE)
  private val keyboards get() = context.getSystemService(InputMethodManager::class.java)
  private val id get() = ComponentName(context, KeyboardService::class.java).flattenToShortString()

  override fun definition() = ModuleDefinition {
    Name("Keyboard")

    /** Its name for Android. */
    Function("id") { id }
    /** "off", "on" (it may be chosen) or "chosen" (every app has it). */
    Function("state") {
      when {
        Settings.Secure.getString(context.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)?.let(ComponentName::unflattenFromString)?.packageName == context.packageName -> "chosen"
        runCatching { keyboards.enabledInputMethodList.any { it.packageName == context.packageName } }.getOrDefault(false) -> "on"
        else -> "off"
      }
    }
    /** Android's list of keyboards, where it is switched on. */
    Function("openList") { context.startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    /** Android's question which keyboard to use. */
    Function("choose") { keyboards.showInputMethodPicker() }
    /** Whether it may see the phone's screenshots and recordings. */
    Function("seesPictures") { Album.allowed(context) }
    /** It keeps what was copied, and knows short words. */
    Function("hasClips") { true }
    Function("askPictures") { PicturesActivity.open(appContext.currentActivity ?: context) }
    Function("options") { JSONObject(saved.all.filterKeys { it != Options.CODE && it != "emoji" }).toString() }
    Function("setFlag") { key: String, on: Boolean ->
      saved.edit().putBoolean(key, on).apply()
      // Switched off, nothing of it stays.
      if (key == "clips" && !on) { Clips.clear(context); KeyboardService.forgetClips() }
    }
    Function("setWord") { key: String, value: String -> saved.edit().putString(key, value).apply() }
    Function("forget") {
      File(context.filesDir, "keyboard-words.txt").delete()
      Clips.clear(context)
      saved.edit().remove("emoji").apply()
      KeyboardService.forget()
      KeyboardService.forgetClips()
    }
  }
}
