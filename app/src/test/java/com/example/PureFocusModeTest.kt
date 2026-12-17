package com.example

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.example.data.model.VideoItem
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.ui.PlayerMode
import com.example.ui.PlayerUiState
import com.example.ui.components.PureFocusFullscreenOverlay
import com.example.ui.screens.PlayerScreenOverlay
import com.example.ui.theme.PurePlayTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PureFocusModeTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun playerScreen_providesOneTapPureFocusEntryFromDockAndShortcutBubble() {
        var focusEntryCount = 0
        val sampleVideo = VideoItem("jfKfPfyJRdk", "Deep Focus Study Stream", "Focus Channel", "LIVE")

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                PlayerScreenOverlay(
                    playerState = PlayerUiState(
                        activeVideo = sampleVideo,
                        isExpanded = true,
                        mode = PlayerMode.CLEAN_WEB
                    ),
                    shieldSettings = ShieldSettings(),
                    sessionBlockedCount = 0,
                    savedVideoIds = emptySet(),
                    videoSurfaceContent = { mod -> Box(mod.fillMaxSize()) },
                    onMinimize = {},
                    onClose = {},
                    onEnterPip = {},
                    onToggleSave = {},
                    onSwitchMode = {},
                    onSelectSpeed = {},
                    onToggleLoop = {},
                    onToggleAudioOnly = {},
                    onToggleAutoplay = {},
                    onSeekBy = {},
                    onTogglePlayPause = {},
                    onPlayNext = {},
                    onOpenQuickSettings = {},
                    onOpenEq = {},
                    onOpenSleepTimer = {},
                    onToggleFullscreen = {},
                    onEnterPureFocusMode = { focusEntryCount += 1 },
                    onSelectRelated = {}
                )
            }
        }

        // 1-tap bottom dock button triggers Pure Focus Mode
        composeRule.onNodeWithTag("player_pure_focus_button").assertIsDisplayed().performClick()
        assertEquals(1, focusEntryCount)

        // Floating shortcut bubble also exposes Pure Focus Mode
        composeRule.onNodeWithTag("player_shortcut_bubble").assertIsDisplayed().performClick()
        composeRule.onNodeWithTag("player_shortcut_pure_focus_button")
            .performScrollTo()
            .assertIsDisplayed()
            .performClick()
        assertEquals(2, focusEntryCount)
    }

    @Test
    fun pureFocusOverlay_hidesAllSecondaryButtonsByDefaultAndExitsOnDemand() {
        var exited = false

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                PureFocusFullscreenOverlay(
                    onExitPureFocus = { exited = true },
                    videoSurfaceContent = { mod -> Box(mod.fillMaxSize()) }
                )
            }
        }

        composeRule.onNodeWithTag("pure_focus_fullscreen_screen").assertIsDisplayed()

        // Zero persistent secondary navigation, quick settings, or suggestion controls shown
        assertEquals(0, composeRule.onAllNodesWithTag("fullscreen_quick_settings_button").fetchSemanticsNodes().size)
        assertEquals(0, composeRule.onAllNodesWithTag("exit_fullscreen_button").fetchSemanticsNodes().size)
        assertEquals(0, composeRule.onAllNodesWithTag("player_shortcut_bubble").fetchSemanticsNodes().size)
        assertEquals(0, composeRule.onAllNodesWithTag("pure_focus_exit_button").fetchSemanticsNodes().size)

        // Tapping the discreet corner reveal zone brings up the temporary exit pill
        composeRule.onNodeWithTag("pure_focus_reveal_exit_zone").performClick()
        composeRule.onNodeWithTag("pure_focus_exit_button").assertIsDisplayed().performClick()
        assertTrue(exited)
    }
}
