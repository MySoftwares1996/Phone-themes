buildscript {
    // The Android plugin brings its own Kotlin; this moves it to the version the Compose plugin matches.
    dependencies { classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.4.21") }
}
plugins {
    id("com.android.application") version "9.2.1" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.4.21" apply false
    id("com.google.devtools.ksp") version "2.3.16" apply false
    id("com.google.dagger.hilt.android") version "2.61" apply false
}
