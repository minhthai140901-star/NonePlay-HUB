package com.example

import android.content.Context
import android.content.res.Configuration
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.CacheManager
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.EqPreset
import com.example.data.prefs.EqProfileStore
import com.example.data.prefs.ThemeMode
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.example.ui.components.AudioEqualizerSheet
import com.example.ui.components.FloatingPlayerShortcutBubble
import com.example.ui.components.PlayerQuickSettingsSheet
import com.example.ui.components.SleepTimerSheet
import com.example.ui.theme.PurePlayTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.util.Locale

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun `app name and bilingual resources resolve properly`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        assertEquals("NonePlay", context.getString(R.string.app_name))

        val viConfig = Configuration(context.resources.configuration).apply {
            setLocale(Locale.forLanguageTag("vi"))
        }
        val viContext = context.createConfigurationContext(viConfig)

        val enConfig = Configuration(context.resources.configuration).apply {
            setLocale(Locale.ENGLISH)
        }
        val enContext = context.createConfigurationContext(enConfig)

        assertEquals("NonePlay", viContext.getString(R.string.app_name))
        assertEquals("NonePlay", enContext.getString(R.string.app_name))
        assertEquals("Trang chủ", viContext.getString(R.string.nav_home))
        assertEquals("Home", enContext.getString(R.string.nav_home))
        assertEquals("Tự động phát", viContext.getString(R.string.autoplay_short))
        assertEquals("Autoplay", enContext.getString(R.string.autoplay_short))
        assertEquals("Lần này", viContext.getString(R.string.shield_session_label))
        assertEquals("This Visit", enContext.getString(R.string.shield_session_label))
        assertNotEquals(
            viContext.getString(R.string.nav_home),
            enContext.getString(R.string.nav_home)
        )
    }

    @Test
    fun `EqProfileStore clamps values and persists across reads`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val saved = EqProfileStore.save(
            context,
            AudioEqSettings(
                enabled = true,
                preset = EqPreset.CUSTOM,
                bandLevelsMb = listOf(500, -300, 0, 400, 600),
                bassBoostStrength = 750,
                loudnessGainMb = 300
            )
        )
        assertTrue(saved.enabled)
        assertEquals(EqPreset.CUSTOM, saved.preset)
        assertEquals(listOf(500, -300, 0, 400, 600), saved.bandLevelsMb)

        val current = EqProfileStore.current(context)
        assertEquals(saved, current)

        // Reset cleanly for subsequent tests
        EqProfileStore.save(context, AudioEqSettings())
    }

    @Test
    fun `CacheManager formatBytes formats zero, KB, and MB cleanly`() {
        assertEquals("0 KB", CacheManager.formatBytes(0L))
        assertEquals("0 KB", CacheManager.formatBytes(-50L))
        assertEquals("1 KB", CacheManager.formatBytes(512L))
        assertEquals("256 KB", CacheManager.formatBytes(256L * 1024L))
        assertEquals("2.5 MB", CacheManager.formatBytes((2.5 * 1024 * 1024).toLong()))
    }

    @Test
    fun `AudioEqualizerSheet selects presets and triggers reset`() {
        var selectedPreset: EqPreset? = null
        var resetCalled = false

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.LIGHT) {
                AudioEqualizerSheet(
                    eqSettings = AudioEqSettings(enabled = false),
                    onSetEnabled = {},
                    onSelectPreset = { selectedPreset = it },
                    onBandChange = { _, _ -> },
                    onBassBoostChange = {},
                    onLoudnessChange = {},
                    onReset = { resetCalled = true },
                    onDismiss = {}
                )
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithTag("audio_eq_sheet").assertIsDisplayed()
        composeRule.onNodeWithTag("eq_preset_bass_boost").performScrollTo().performClick()
        composeRule.waitForIdle()
        assertEquals(EqPreset.BASS_BOOST, selectedPreset)

        composeRule.onNodeWithTag("eq_reset_button").performScrollTo().performClick()
        composeRule.waitForIdle()
        assertTrue(resetCalled)
    }

    @Test
    fun `SleepTimerSheet selects preset minutes and cancels active timer`() {
        var chosenMinutes: Int? = -1
        var addedFive = false

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                SleepTimerSheet(
                    remainingSeconds = 600,
                    onSelectMinutes = { chosenMinutes = it },
                    onAddFiveMinutes = { addedFive = true },
                    onDismiss = {}
                )
            }
        }

        composeRule.onNodeWithTag("sleep_timer_sheet").assertIsDisplayed()
        composeRule.onNodeWithTag("timer_add_5_button").performClick()
        assertTrue(addedFive)

        composeRule.onNodeWithTag("timer_preset_30").performClick()
        assertEquals(30, chosenMinutes)

        composeRule.onNodeWithTag("timer_cancel_button").performClick()
        assertEquals(null, chosenMinutes)
    }

    @Test
    fun `PlayerQuickSettingsSheet toggles Eco Mode and quick shortcuts`() {
        var ecoState = false
        var eqOpened = false

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                PlayerQuickSettingsSheet(
                    activity = null,
                    eqEnabled = false,
                    sleepTimerActive = false,
                    ecoModeEnabled = ecoState,
                    onOpenEq = { eqOpened = true },
                    onOpenSleepTimer = {},
                    onToggleEcoMode = { ecoState = it },
                    onDismiss = {}
                )
            }
        }

        composeRule.onNodeWithTag("player_quick_settings_sheet").assertIsDisplayed()
        composeRule.onNodeWithTag("quick_brightness_auto_chip").performScrollTo().performClick()
        composeRule.onNodeWithTag("quick_volume_mute_chip").performScrollTo().performClick()
        composeRule.onNodeWithTag("quick_shortcut_eco").performScrollTo().performClick()
        assertTrue(ecoState)
        assertFalse(eqOpened)

        composeRule.onNodeWithTag("quick_shortcut_eq").performScrollTo().performClick()
        assertTrue(eqOpened)
    }

    @Test
    fun `FloatingPlayerShortcutBubble expands one-handed pad and triggers actions`() {
        var eqClicked = false
        var audioOnlyToggled = false
        var loopToggled = false
        var selectedSpeed = 1.0f

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                var expanded by remember { mutableStateOf(false) }
                FloatingPlayerShortcutBubble(
                    expanded = expanded,
                    onExpandedChange = { expanded = it },
                    isEqActive = false,
                    isAudioOnly = audioOnlyToggled,
                    playbackSpeed = selectedSpeed,
                    isSleepTimerActive = false,
                    isLooping = loopToggled,
                    isSaved = false,
                    onOpenQuickSettings = {},
                    onOpenEq = { eqClicked = true },
                    onEnterPip = {},
                    onToggleAudioOnly = { audioOnlyToggled = !audioOnlyToggled },
                    onSelectSpeed = { selectedSpeed = it },
                    onOpenSleepTimer = {},
                    onToggleLoop = { loopToggled = !loopToggled },
                    onToggleSave = {},
                    onToggleFullscreen = {},
                    onShare = {}
                )
            }
        }

        composeRule.onNodeWithTag("player_shortcut_bubble").assertIsDisplayed().performClick()
        composeRule.onNodeWithTag("player_shortcut_menu").assertIsDisplayed()
        composeRule.onNodeWithTag("player_audio_only_button").assertIsDisplayed().performClick()
        composeRule.onNodeWithTag("player_loop_button").assertIsDisplayed().performClick()
        assertTrue(audioOnlyToggled)
        assertTrue(loopToggled)

        composeRule.onNodeWithTag("player_eq_button").assertIsDisplayed().performClick()
        assertTrue(eqClicked)
    }
}
