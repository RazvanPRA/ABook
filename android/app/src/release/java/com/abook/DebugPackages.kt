package com.abook

import com.facebook.react.ReactPackage

/** Release builds have no debug-only native modules (see `src/debug`). */
object DebugPackages {
  fun all(): List<ReactPackage> = emptyList()
}
