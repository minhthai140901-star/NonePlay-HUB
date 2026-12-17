package com.example

import com.example.data.prefs.ShieldSettings
import com.example.ui.components.SHORTCUT_BUBBLE_IDLE_FADE_DELAY_MS
import com.example.ui.components.computeShortcutBubbleTargetAlpha
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Verifies the 0%..100% floating shortcut bubble opacity math and defaults:
 * - 0% maps to 0f when idle (fully transparent), 100% maps to 1f (fully solid).
 * - Out-of-range values clamp safely to 0f..1f.
 * - Any active interaction (expanded menu, dragging, or post-tap grace period)
 *   brightens the bubble immediately to 1f even when configured at 0%.
 */
class ShortcutBubbleOpacityTest {

    @Test
    fun defaultShieldSettings_startsAtFullOpacity() {
        val defaults = ShieldSettings()
        assertEquals(100, defaults.shortcutBubbleOpacityPercent)
    }

    @Test
    fun idleOpacity_mapsPercentLinearlyFrom0To100() {
        assertEquals(0f, computeShortcutBubbleTargetAlpha(0, false, false, false), 0.0001f)
        assertEquals(0.30f, computeShortcutBubbleTargetAlpha(30, false, false, false), 0.0001f)
        assertEquals(0.60f, computeShortcutBubbleTargetAlpha(60, false, false, false), 0.0001f)
        assertEquals(1f, computeShortcutBubbleTargetAlpha(100, false, false, false), 0.0001f)
    }

    @Test
    fun idleOpacity_clampsOutOfRangePercentages() {
        assertEquals(0f, computeShortcutBubbleTargetAlpha(-25, false, false, false), 0.0001f)
        assertEquals(1f, computeShortcutBubbleTargetAlpha(180, false, false, false), 0.0001f)
    }

    @Test
    fun interactionStates_brightenToFullOpacityEvenWhenSetToZero() {
        assertEquals(1f, computeShortcutBubbleTargetAlpha(0, expanded = true, isDragging = false, isRecentlyInteracted = false), 0.0001f)
        assertEquals(1f, computeShortcutBubbleTargetAlpha(0, expanded = false, isDragging = true, isRecentlyInteracted = false), 0.0001f)
        assertEquals(1f, computeShortcutBubbleTargetAlpha(0, expanded = false, isDragging = false, isRecentlyInteracted = true), 0.0001f)
        assertEquals(1f, computeShortcutBubbleTargetAlpha(20, expanded = true, isDragging = true, isRecentlyInteracted = true), 0.0001f)
    }

    @Test
    fun idleFadeDelay_isPositiveGraceWindow() {
        assertTrue(SHORTCUT_BUBBLE_IDLE_FADE_DELAY_MS in 1000L..3000L)
    }
}
