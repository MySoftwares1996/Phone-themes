# Google's code scanner (ML Kit) finds its parts by name at run time. Shrunk away, starting it fails with a
# NullPointerException.
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_** { *; }

# Bank mode's setup: parts found by name at run time.
-keep class android.sun.** { *; }
-keep class org.conscrypt.** { *; }
-keep class io.github.muntashirakon.** { *; }
