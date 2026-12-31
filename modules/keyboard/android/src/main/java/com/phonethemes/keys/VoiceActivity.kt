package com.phonethemes.keys

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognizerIntent
import android.widget.Toast

/** Asks for the microphone, or shows the phone's own page for speaking. A keyboard can do neither by itself. */
class VoiceActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    if (state != null) return
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 1) else listen()
  }

  override fun onRequestPermissionsResult(code: Int, asked: Array<out String>, given: IntArray) {
    if (given.firstOrNull() != PackageManager.PERMISSION_GRANTED) Toast.makeText(this, "To speak, allow the microphone", Toast.LENGTH_LONG).show()
    finish()
  }

  private fun listen() {
    @Suppress("DEPRECATION")
    runCatching { startActivityForResult(Talk.ask(intent.getStringExtra("language") ?: "en-IN"), 2) }.onFailure {
      Toast.makeText(this, "This phone has no app for speaking", Toast.LENGTH_LONG).show()
      finish()
    }
  }

  @Deprecated("Deprecated in Java")
  override fun onActivityResult(code: Int, result: Int, data: Intent?) {
    heard = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
    finish()
  }

  companion object {
    /** What was said there, until the keyboard is back in the field. */
    var heard: String? = null
    fun open(from: Context, language: String) = from.startActivity(Intent(from, VoiceActivity::class.java).putExtra("language", language).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
  }
}
