package com.example.util

import android.app.Activity
import android.content.pm.ActivityInfo
import android.os.Build
import android.view.Display

/**
 * Immutable snapshot of an Android [Display.Mode] for pure JVM testing and runtime refresh selection.
 */
data class DisplayModeSpec(
    val modeId: Int,
    val physicalWidth: Int,
    val physicalHeight: Int,
    val refreshRate: Float
)

/**
 * Optimizes window refresh rate (90Hz / 120Hz / 144Hz LTPO), native QHD+/4K sharpness,
 * and Wide Color Gamut (DCI-P3 OLED) on high-end Android phones while gracefully saving power
 * when Battery & Data Saver (Eco Mode) is enabled or when running on virtualized/headless GPUs.
 */
object DisplayOptimizationHelper {

    fun isHighDensityDisplay(densityDpi: Int): Boolean = densityDpi >= 440

    /**
     * Selects the optimal display mode matching the screen's native physical resolution:
     * - Normal mode: maximizes refresh rate (e.g. 144Hz / 120Hz / 90Hz) for ultra-fluid scrolling.
     * - Eco mode: picks the most power-efficient ~60Hz mode (>= 59Hz) to save LTPO OLED battery.
     */
    fun selectOptimalDisplayMode(
        modes: List<DisplayModeSpec>,
        currentWidth: Int,
        currentHeight: Int,
        ecoModeEnabled: Boolean
    ): DisplayModeSpec? {
        if (modes.isEmpty()) return null
        val nativeResModes = modes.filter {
            it.physicalWidth == currentWidth && it.physicalHeight == currentHeight
        }.ifEmpty { modes }

        return if (ecoModeEnabled) {
            val smoothSixty = nativeResModes
                .filter { it.refreshRate >= 58.5f }
                .minByOrNull { it.refreshRate }
            smoothSixty ?: nativeResModes.maxByOrNull { it.refreshRate }
        } else {
            nativeResModes.maxByOrNull { it.refreshRate }
        }
    }

    /**
     * Applies optimal refresh rate and Wide Color Gamut on the host Activity window.
     * Safe no-op on older Android versions or headless/missing-rendernode environments.
     */
    fun applyOptimalDisplaySettings(
        activity: Activity,
        ecoModeEnabled: Boolean
    ) {
        if (WebViewStabilityHelper.isMissingRenderNodeEnvironment()) return

        runCatching {
            val window = activity.window ?: return
            val display: Display? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                activity.display
            } else {
                @Suppress("DEPRECATION")
                activity.windowManager?.defaultDisplay
            }

            if (display != null) {
                val activeMode = display.mode
                val supported = display.supportedModes.orEmpty().map {
                    DisplayModeSpec(
                        modeId = it.modeId,
                        physicalWidth = it.physicalWidth,
                        physicalHeight = it.physicalHeight,
                        refreshRate = it.refreshRate
                    )
                }
                val chosen = selectOptimalDisplayMode(
                    modes = supported,
                    currentWidth = activeMode.physicalWidth,
                    currentHeight = activeMode.physicalHeight,
                    ecoModeEnabled = ecoModeEnabled
                )
                if (chosen != null && chosen.modeId != window.attributes.preferredDisplayModeId) {
                    val attrs = window.attributes
                    attrs.preferredDisplayModeId = chosen.modeId
                    attrs.preferredRefreshRate = chosen.refreshRate
                    window.attributes = attrs
                }

                // Unlock DCI-P3 Wide Color Gamut on OLED/AMOLED displays for richer gradients & HDR-class tones
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                    display.isWideColorGamut &&
                    WebViewStabilityHelper.shouldEnableWideColorGamut()
                ) {
                    val targetColorMode = if (ecoModeEnabled) {
                        ActivityInfo.COLOR_MODE_DEFAULT
                    } else {
                        ActivityInfo.COLOR_MODE_WIDE_COLOR_GAMUT
                    }
                    if (window.colorMode != targetColorMode) {
                        window.colorMode = targetColorMode
                    }
                }
            }
        }
    }
}
