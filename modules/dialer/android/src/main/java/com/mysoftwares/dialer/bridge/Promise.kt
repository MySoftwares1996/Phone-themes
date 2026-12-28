package com.mysoftwares.dialer.bridge

/** What [DialerBridge] answers through; [DialerModule] connects it to Expo's promise. */
interface Promise {
    fun resolve(value: Any?)
    fun reject(code: String, message: String?, cause: Throwable? = null)
}
