package com.mysoftwares.dialer.data

import android.Manifest
import android.content.Context
import android.telecom.PhoneAccount
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager

data class SimAccount(val id: String, val handle: PhoneAccountHandle, val label: String, val number: String?)

object Sims {
    /** SIM-backed calling accounts. Empty without READ_PHONE_STATE, or on single-SIM phones. */
    fun list(ctx: Context): List<SimAccount> {
        if (!ctx.has(Manifest.permission.READ_PHONE_STATE)) return emptyList()
        return runCatching {
            val tm = ctx.getSystemService(TelecomManager::class.java)
            tm.callCapablePhoneAccounts.mapNotNull { h ->
                val acc = tm.getPhoneAccount(h) ?: return@mapNotNull null
                if (!acc.hasCapabilities(PhoneAccount.CAPABILITY_SIM_SUBSCRIPTION)) return@mapNotNull null
                SimAccount(idOf(h), h, acc.label?.toString().orEmpty().ifBlank { ctx.getString(com.mysoftwares.dialer.R.string.dialer_sim) }, acc.address?.schemeSpecificPart)
            }
        }.getOrDefault(emptyList())
    }

    fun idOf(h: PhoneAccountHandle) = "${h.componentName.flattenToString()}|${h.id}"

    /** The saved default SIM, if it is still present. */
    fun default(ctx: Context, sims: List<SimAccount>): SimAccount? {
        val id = AppPrefs.defaultSimId(ctx) ?: return null
        return sims.firstOrNull { it.id == id }
    }

    fun mask(number: String?): String = number?.takeIf { it.length > 4 }?.let { "\u2022\u2022\u2022\u2022 " + it.takeLast(4) } ?: ""
}
