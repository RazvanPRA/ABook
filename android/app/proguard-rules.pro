# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# The neural voice (M6): sherpa-onnx's JNI finds its Kotlin classes and fields by name, and calls
# `invoke([F)Ljava/lang/Integer;` on the generate callback.
-keep class com.k2fsa.sherpa.onnx.** { *; }
-keep class com.abook.tts.neural.SynthCallback { *; }
