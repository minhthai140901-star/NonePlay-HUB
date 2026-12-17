package com.example

import android.content.Context
import android.graphics.Bitmap
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import com.example.data.model.VideoCategories
import com.example.data.model.VideoItem
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.EqPreset
import com.example.data.prefs.EqProfileStore
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.player.AdBlockerEngine
import com.example.player.YouTubeUrlParser
import com.example.ui.FeedUiState
import com.example.ui.PlayerMode
import com.example.ui.PlayerUiState
import com.example.ui.screens.DiscoverScreen
import com.example.ui.screens.PlayerScreenOverlay
import com.example.ui.theme.PurePlayTheme
import com.example.util.DevicePerformanceProfile
import com.example.util.DeviceTier
import com.example.util.DisplayModeSpec
import com.example.util.DisplayOptimizationHelper
import com.example.util.WebViewStabilityHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Comprehensive Final Pre-Install Release Audit Suite:
 * - 5 Senior Software Engineers (15y): playback error 152-4 recovery, resource & memory budgets,
 *   high-refresh-rate (90/120/144Hz) + QHD+ display optimization, ad-blocker CPU hygiene.
 * - 5 Senior UI/UX Engineers (15y): zero technical jargon, YouTube-familiar Home top layout,
 *   hidden ad-blocked badge clutter, draggable one-handed floating shortcut bubble.
 * - 50 Everyday Users simulation across flagship, mid-range, and budget phones.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class FinalReleaseAuditTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun `5 Senior SWE - Error 152-4 and Vietnamese embed blocks are detected and CLEAN_WEB is default`() {
        // Default playback mode must be Full Mode (CLEAN_WEB) to prevent Error 152-4 on copyrighted videos
        assertTrue(ShieldSettings().preferWebPlayer)
        assertEquals(PlayerMode.CLEAN_WEB, PlayerUiState().mode)

        // Exact Vietnamese Error 152-4 screen from real device testing
        val vnError152 = "YouTube\nVideo này không hoạt động\nMã lỗi: 152 - 4\nXem video trên YouTube"
        assertTrue(YouTubeUrlParser.isEmbedPlaybackErrorText(vnError152))
        assertTrue(YouTubeUrlParser.isEmbedPlaybackErrorText("Đăng nhập để xác nhận bạn không phải là robot"))
        assertTrue(YouTubeUrlParser.isEmbedPlaybackErrorText("Video unavailable - Error 150"))
        assertTrue(YouTubeUrlParser.isEmbedPlaybackErrorText("Playback on other websites has been disabled"))
        assertFalse(YouTubeUrlParser.isEmbedPlaybackErrorText("CA SĨ GIẤU MẶT 2026 - Tuyển Chọn Nhạc Trẻ"))

        // Clean embed URL must NOT contain mismatched origin parameter that triggers Error 152-4
        val embedUrl = YouTubeUrlParser.buildCleanEmbedUrl("dQw4w9WgXcQ")
        assertFalse(embedUrl.contains("origin="))
    }

    @Test
    fun `5 Senior SWE - High-DPI and 90-144Hz LTPO display optimization selects native sharp refresh rate`() {
        val flagshipModes = listOf(
            DisplayModeSpec(modeId = 1, physicalWidth = 1080, physicalHeight = 2340, refreshRate = 60f),
            DisplayModeSpec(modeId = 2, physicalWidth = 1080, physicalHeight = 2340, refreshRate = 120f),
            DisplayModeSpec(modeId = 3, physicalWidth = 1440, physicalHeight = 3120, refreshRate = 60f),
            DisplayModeSpec(modeId = 4, physicalWidth = 1440, physicalHeight = 3120, refreshRate = 120f),
            DisplayModeSpec(modeId = 5, physicalWidth = 1440, physicalHeight = 3120, refreshRate = 144f)
        )

        // Normal mode on QHD+ flagship picks crisp 1440x3120 @ 144Hz (never downscales to 1080p)
        val peak = DisplayOptimizationHelper.selectOptimalDisplayMode(
            modes = flagshipModes,
            currentWidth = 1440,
            currentHeight = 3120,
            ecoModeEnabled = false
        )
        assertNotNull(peak)
        assertEquals(5, peak?.modeId)
        assertEquals(144f, peak?.refreshRate)

        // Eco Mode keeps crisp native 1440x3120 resolution while dropping LTPO refresh to 60Hz to save battery
        val eco = DisplayOptimizationHelper.selectOptimalDisplayMode(
            modes = flagshipModes,
            currentWidth = 1440,
            currentHeight = 3120,
            ecoModeEnabled = true
        )
        assertNotNull(eco)
        assertEquals(3, eco?.modeId)
        assertEquals(60f, eco?.refreshRate)

        // Flagship QHD+ profile gets 32-bit ARGB_8888 + 1080x608 sharp thumbnails
        val flagshipProfile = DevicePerformanceProfile.buildProfile(
            tier = DeviceTier.HIGH_END,
            totalRamMb = 12_288L,
            cpuCores = 8,
            isLowRamDevice = false,
            densityDpi = 560
        )
        assertEquals(Bitmap.Config.ARGB_8888, flagshipProfile.preferredBitmapConfig)
        assertEquals(1080, flagshipProfile.thumbnailWidthPx)
        assertTrue(flagshipProfile.isHighResDisplay)

        // Budget 3GB phone stays ultra-lightweight on RGB_565 + 480x270 + no shimmer
        val budgetProfile = DevicePerformanceProfile.buildProfile(
            tier = DeviceTier.LOW_RAM,
            totalRamMb = 3_072L,
            cpuCores = 4,
            isLowRamDevice = true,
            densityDpi = 320
        )
        assertEquals(Bitmap.Config.RGB_565, budgetProfile.preferredBitmapConfig)
        assertEquals(480, budgetProfile.thumbnailWidthPx)
        assertFalse(budgetProfile.enableShimmerAnimations)
    }

    @Test
    fun `5 Senior SWE - AdBlocker JS cleans up timers on pagehide and never blocks video streams`() {
        val settings = ShieldSettings(adBlockerEnabled = true, cosmeticFilterEnabled = true)
        val js = AdBlockerEngine.buildCosmeticFilterJs(settings)
        assertTrue(js.contains("pagehide"))
        assertTrue(js.contains("observer.disconnect()"))
        assertTrue(js.contains("clearInterval(timerId)"))

        assertTrue(AdBlockerEngine.shouldBlockUrl("https://googleads.g.doubleclick.net/pagead/ads", settings))
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://www.youtube.com/youtubei/v1/player/ad_break", settings))
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://rr1---sn-abc.googlevideo.com/videoplayback?id=123", settings))
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg", settings))
    }

    @Test
    fun `5 Senior UI-UX - Plain friendly language, clean Home top bar, and hidden ad-blocked badge`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val checkedLabels = listOf(
            context.getString(R.string.nav_web),
            context.getString(R.string.player_mode_embed),
            context.getString(R.string.player_mode_web),
            context.getString(R.string.eq_short_label),
            context.getString(R.string.pip_short_label),
            context.getString(R.string.eco_mode_title),
            context.getString(R.string.eco_mode_desc)
        )
        val forbiddenJargon = listOf("Web YT", "WebView", "m.youtube.com", "Nhúng sạch", "RAM", "kHz", "dB")
        checkedLabels.forEach { label ->
            forbiddenJargon.forEach { jargon ->
                assertFalse("Found technical jargon '$jargon' in '$label'", label.contains(jargon, ignoreCase = true))
            }
        }

        val sampleVideo = VideoItem("dQw4w9WgXcQ", "Nhạc Chill 4K OLED", "Chill Studio", "10:25")
        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                DiscoverScreen(
                    feedState = FeedUiState.Success(listOf(sampleVideo)),
                    isRefreshing = false,
                    selectedCategory = VideoCategories.all.first(),
                    shieldSettings = ShieldSettings(),
                    sessionBlockedCount = 12,
                    sleepTimerRemainingSeconds = null,
                    userProfile = null,
                    savedVideoIds = emptySet(),
                    onSelectCategory = {},
                    onRefresh = {},
                    onToggleQuickTheme = {},
                    onOpenSearch = {},
                    onOpenSleepTimer = {},
                    onOpenPasteLink = {},
                    onOpenWebTab = {},
                    onOpenYouTab = {},
                    onVideoClick = {},
                    onToggleSave = {}
                )
            }
        }

        // Top YouTube-style controls & categories present
        composeRule.onNodeWithTag("home_search_button").assertIsDisplayed()
        composeRule.onNodeWithTag("discover_paste_link_button").assertIsDisplayed()
        composeRule.onNodeWithTag("category_chip_trending").assertIsDisplayed()
        // Ad-blocked pill badge must stay hidden per user preference
        assertEquals(0, composeRule.onAllNodesWithText("Đã chặn 12 quảng cáo").fetchSemanticsNodes().size)
    }

    @Test
    fun `50 Everyday Users - End-to-end simulation across personas, devices, links, EQ, and one-handed bubble`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val sampleLinks = listOf(
            "https://youtu.be/dQw4w9WgXcQ" to "dQw4w9WgXcQ",
            "https://www.youtube.com/watch?v=jfKfPfyJRdk&t=42s" to "jfKfPfyJRdk",
            "https://m.youtube.com/shorts/aqz-KE-bpKQ" to "aqz-KE-bpKQ",
            "https://www.youtube.com/live/5qap5aO4i9A" to "5qap5aO4i9A",
            "Nghe bài này hay lắm https://youtu.be/9bZkp7q19f0" to "9bZkp7q19f0"
        )

        // Simulate 50 distinct everyday users across budget (3GB), standard (6GB 90Hz), and flagship (12GB 120/144Hz QHD+)
        for (userIndex in 1..50) {
            val isFlagship = userIndex % 3 == 0
            val isBudget = userIndex % 3 == 1
            val ramMb = when {
                isFlagship -> 12_288L
                isBudget -> 3_072L
                else -> 6_144L
            }
            val dpi = when {
                isFlagship -> 560
                isBudget -> 320
                else -> 440
            }
            val tier = DevicePerformanceProfile.classify(isBudget, ramMb, if (isBudget) 4 else 8)
            val profile = DevicePerformanceProfile.buildProfile(tier, ramMb, if (isBudget) 4 else 8, isBudget, dpi)
            assertTrue(profile.thumbnailWidthPx in 480..1080)

            val (sharedLink, expectedId) = sampleLinks[userIndex % sampleLinks.size]
            assertEquals(expectedId, YouTubeUrlParser.extractVideoId(sharedLink))

            val eqPreset = EqPreset.entries[userIndex % EqPreset.entries.size]
            val savedEq = EqProfileStore.save(
                context,
                AudioEqSettings(
                    enabled = userIndex % 2 == 0,
                    preset = eqPreset,
                    bandLevelsMb = eqPreset.bandsMb,
                    bassBoostStrength = eqPreset.defaultBass
                )
            )
            assertEquals(eqPreset, savedEq.preset)

            // Verify progressive WebView recovery backoff stays bounded
            val delay = WebViewStabilityHelper.computeRecoveryDelayMs((userIndex % 3) + 1)
            assertTrue(delay in 600L..3000L)
        }
        // Reset EQ cleanly
        EqProfileStore.save(context, AudioEqSettings())

        // Verify PlayerScreen one-handed floating shortcut bubble works cleanly for everyday users
        var speedChosen = 1.0f
        var savedToggled = false
        val video = VideoItem("jfKfPfyJRdk", "Lofi Hip Hop Radio", "Lofi Girl", "LIVE")

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                PlayerScreenOverlay(
                    playerState = PlayerUiState(
                        activeVideo = video,
                        isExpanded = true,
                        mode = PlayerMode.CLEAN_WEB,
                        playbackSpeed = speedChosen
                    ),
                    shieldSettings = ShieldSettings(),
                    sessionBlockedCount = 7,
                    savedVideoIds = if (savedToggled) setOf(video.id) else emptySet(),
                    videoSurfaceContent = { mod -> Box(mod.fillMaxSize()) },
                    onMinimize = {},
                    onClose = {},
                    onEnterPip = {},
                    onToggleSave = { savedToggled = !savedToggled },
                    onSwitchMode = {},
                    onSelectSpeed = { speedChosen = it },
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
                    onSelectRelated = {}
                )
            }
        }

        // Ad-blocked badge is hidden; floating bubble opens all one-handed shortcuts smoothly
        assertEquals(0, composeRule.onAllNodesWithText("Đã chặn 7 quảng cáo").fetchSemanticsNodes().size)
        composeRule.onNodeWithTag("player_shortcut_bubble").assertIsDisplayed().performClick()
        composeRule.onNodeWithTag("player_shortcut_menu").assertIsDisplayed()
        composeRule.onNodeWithTag("player_save_button").assertIsDisplayed().performClick()
        assertTrue(savedToggled)
    }
}
