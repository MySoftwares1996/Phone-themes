package com.mysoftwares.dialer

import androidx.core.content.FileProvider

/** Its own class, so the manifest never clashes with another library's FileProvider. */
class DialerFileProvider : FileProvider()
