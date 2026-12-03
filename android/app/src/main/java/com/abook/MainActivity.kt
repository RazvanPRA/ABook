package com.abook

import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory
import com.zoontek.rnbootsplash.RNBootSplash

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "ABook"

  /**
   * react-native-screens: discard fragment state persisted across Activity restarts, which would
   * otherwise crash on restore (see react-native-screens README).
   * react-native-bootsplash: keep the native splash until JS calls BootSplash.hide().
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    RNBootSplash.init(this, R.style.BootTheme)
    super.onCreate(savedInstanceState)
  }

  /**
   * A link can arrive while JS is still loading, when nobody listens for it. Keeping its intent
   * makes `Linking.getInitialURL` return it instead of the one the app was started with.
   */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
  }

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
        /**
         * M8 measurements: `am start … --ez abookPerf true` turns on the `AbookPerf` logcat
         * markers (the `perf` prop of `App`). Off for every normal launch, release included.
         */
        override fun getLaunchOptions(): Bundle =
            Bundle().apply {
              putBoolean(PERF_PROP, this@MainActivity.intent?.getBooleanExtra(PERF_EXTRA, false) == true)
            }
      }

  private companion object {
    const val PERF_EXTRA = "abookPerf"
    const val PERF_PROP = "perf"
  }
}
