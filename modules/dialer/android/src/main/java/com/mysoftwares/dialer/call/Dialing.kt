package com.mysoftwares.dialer.call

import android.Manifest
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telephony.PhoneNumberUtils
import android.widget.Toast
import com.mysoftwares.dialer.R
import com.mysoftwares.dialer.data.has

/** Starting calls through Telecom (works for emergency numbers too). */
object Dialing {
    fun place(ctx: Context, number: String, account: PhoneAccountHandle? = null) {
        if (number.isBlank()) return
        if (!ctx.has(Manifest.permission.CALL_PHONE)) {
            Toast.makeText(ctx, R.string.dialer_call_permission_needed, Toast.LENGTH_SHORT).show()
            return
        }
        try {
            val extras = Bundle().apply {
                if (account != null) putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, account)
            }
            ctx.getSystemService(TelecomManager::class.java).placeCall(Uri.fromParts("tel", number, null), extras)
        } catch (e: SecurityException) {
            Toast.makeText(ctx, R.string.dialer_call_failed, Toast.LENGTH_SHORT).show()
        }
    }

    fun voicemail(ctx: Context) {
        if (!ctx.has(Manifest.permission.CALL_PHONE)) {
            Toast.makeText(ctx, R.string.dialer_call_permission_needed, Toast.LENGTH_SHORT).show()
            return
        }
        try {
            ctx.getSystemService(TelecomManager::class.java).placeCall(Uri.fromParts("voicemail", "", null), Bundle())
        } catch (e: SecurityException) {
            Toast.makeText(ctx, R.string.dialer_call_failed, Toast.LENGTH_SHORT).show()
        }
    }

    @Suppress("DEPRECATION")
    fun isEmergency(number: String) = PhoneNumberUtils.isEmergencyNumber(number)
}
