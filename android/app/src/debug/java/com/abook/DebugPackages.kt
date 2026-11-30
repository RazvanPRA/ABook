package com.abook

import com.abook.spike.SpikeSynthModule
import com.facebook.react.BaseReactPackage
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** Native modules only debug builds have; release has an empty list (`src/release`). */
object DebugPackages {
  fun all(): List<ReactPackage> = listOf(SpikePackage())

  private class SpikePackage : BaseReactPackage() {
    override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
        if (name == SpikeSynthModule.NAME) SpikeSynthModule(reactContext) else null

    override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
      mapOf(
          SpikeSynthModule.NAME to
              ReactModuleInfo(
                  name = SpikeSynthModule.NAME,
                  className = SpikeSynthModule.NAME,
                  canOverrideExistingModule = false,
                  needsEagerInit = false,
                  isCxxModule = false,
                  isTurboModule = false,
              ))
    }
  }
}
