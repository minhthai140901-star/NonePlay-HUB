package com.example

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import com.example.data.model.VideoItem
import com.example.data.prefs.ShieldSettings
import com.example.player.AdBlockerEngine
import com.example.ui.AccountUiState
import com.example.ui.CacheUiState
import com.example.ui.PlayerMode
import com.example.ui.PlayerUiState
import com.example.ui.components.AuthUrlMatcher
import com.example.ui.screens.LibraryScreen
import com.example.ui.screens.PlayerScreenOverlay
import com.example.ui.theme.PurePlayTheme
import com.example.util.DevicePerformanceProfile
import com.example.util.DeviceTier
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class DeviceCompatibilityTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun player_blocksGoogleTermsAndPolicyRedirectsFromHijackingVideoViewport() {
        val blockedPolicyUrls = listOf(
            "https://policies.google.com/terms?hl=vi",
            "https://policies.google.com/privacy?hl=vi",
            "https://www.google.com/intl/vi/policies/terms/",
            "https://www.youtube.com/t/terms",
            "https://www.youtube.com/t/privacy",
            "https://support.google.com/youtube/answer/171780"
        )
        blockedPolicyUrls.forEach { url ->
            assertTrue("Expected policy/help URL to be detected: $url", AuthUrlMatcher.isPolicyOrHelpUrl(url))
            assertFalse("Policy URL must never be allowed in video viewport: $url", AuthUrlMatcher.isAllowedVideoPlayerUrl(url))
        }

        // Real sign-in still triggers full-screen auth browser
        assertTrue(AuthUrlMatcher.isAuthOrConsentUrl("https://accounts.google.com/ServiceLogin?service=youtube"))
        assertFalse(AuthUrlMatcher.isAllowedVideoPlayerUrl("https://accounts.google.com/ServiceLogin?service=youtube"))

        // Valid YouTube video playback URLs remain allowed
        assertTrue(AuthUrlMatcher.isAllowedVideoPlayerUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"))
        assertTrue(AuthUrlMatcher.isAllowedVideoPlayerUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ"))
    }

    @Test
    fun adBlocker_preservesBotGuardEndpointWhileBlockingRealAds() {
        val settings = ShieldSettings(adBlockerEnabled = true)
        assertFalse(
            "jnn-pa.googleapis.com must NOT be blocked to avoid YouTube bot/Terms rejection",
            AdBlockerEngine.shouldBlockUrl("https://jnn-pa.googleapis.com/\$rpc/google.internal.waa.v1.Waa/Create", settings)
        )
        assertTrue(
            AdBlockerEngine.shouldBlockUrl("https://googleads.g.doubleclick.net/pagead/id", settings)
        )
        assertTrue(
            AdBlockerEngine.shouldBlockUrl("https://www.youtube.com/api/stats/ads?adformat=1", settings)
        )
    }

    @Test
    fun devicePerformanceProfile_classifiesTiersAndScalesBudgetsProperly() {
        assertEquals(DeviceTier.LOW_RAM, DevicePerformanceProfile.classify(isLowRamDevice = true, totalRamMb = 2048L, cpuCores = 4))
        assertEquals(DeviceTier.LOW_RAM, DevicePerformanceProfile.classify(isLowRamDevice = false, totalRamMb = 3072L, cpuCores = 8))
        assertEquals(DeviceTier.STANDARD, DevicePerformanceProfile.classify(isLowRamDevice = false, totalRamMb = 6144L, cpuCores = 8))
        assertEquals(DeviceTier.HIGH_END, DevicePerformanceProfile.classify(isLowRamDevice = false, totalRamMb = 12288L, cpuCores = 8))

        val low = DevicePerformanceProfile.buildProfile(DeviceTier.LOW_RAM, 2048L, 4, true)
        val std = DevicePerformanceProfile.buildProfile(DeviceTier.STANDARD, 6144L, 8, false)
        val high = DevicePerformanceProfile.buildProfile(DeviceTier.HIGH_END, 12288L, 8, false)

        assertTrue(low.coilMemoryCachePercent < std.coilMemoryCachePercent)
        assertTrue(std.coilMemoryCachePercent < high.coilMemoryCachePercent)
        assertTrue(low.thumbnailWidthPx < std.thumbnailWidthPx)
        assertTrue(low.maxHttpRequests < std.maxHttpRequests)
        assertFalse(low.enableCrossfadeAnimations)
        assertFalse(low.enableShimmerAnimations)
        assertTrue(std.enableCrossfadeAnimations)
    }

    @Test
    fun playerScreenOverlay_rendersCleanlyOnNarrowAndLandscapeFoldableScreens() {
        val sampleVideo = VideoItem(
            id = "dQw4w9WgXcQ",
            title = "CA SĨ GIẤU MẶT 2026 - Tuyển Chọn Nhạc Trẻ Hay Nhất Hiện Nay",
            channelName = "Ca Sĩ Giấu Mặt Top Hit",
            duration = "2:49:03",
            viewsText = "510 N",
            publishedText = "4 tuần trước",
            thumbnailUrl = "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
        )
        val playerState = PlayerUiState(
            activeVideo = sampleVideo,
            isExpanded = true,
            mode = PlayerMode.CLEAN_EMBED,
            relatedVideos = listOf(sampleVideo.copy(id = "9bZkp7q19f0"))
        )

        composeRule.setContent {
            PurePlayTheme {
                // Compact 320dp portrait phone viewport
                Box(modifier = Modifier.size(width = 320.dp, height = 568.dp)) {
                    PlayerScreenOverlay(
                        playerState = playerState,
                        shieldSettings = ShieldSettings(),
                        sessionBlockedCount = 18,
                        savedVideoIds = emptySet(),
                        videoSurfaceContent = { m -> Box(modifier = m) },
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
                        onSelectRelated = {}
                    )
                }
            }
        }

        composeRule.onNodeWithTag("player_expanded_screen").assertIsDisplayed()
        composeRule.onNodeWithTag("player_close_button").assertIsDisplayed()
        composeRule.onNodeWithTag("mode_clean_embed").assertIsDisplayed()
        composeRule.onNodeWithTag("mode_clean_web").assertIsDisplayed()
    }

    @Test
    fun libraryScreen_guestSignInButtonsRenderCleanlyOnCompact320dpScreen() {
        composeRule.setContent {
            PurePlayTheme {
                Box(modifier = Modifier.size(width = 320.dp, height = 640.dp)) {
                    LibraryScreen(
                        accountState = AccountUiState(isSignedIn = false),
                        cacheState = CacheUiState(cacheBytes = 12_000_000L),
                        sleepTimerRemainingSeconds = null,
                        savedVideos = emptyList(),
                        watchHistory = emptyList(),
                        shieldSettings = ShieldSettings(),
                        sessionBlockedCount = 5,
                        onSignInClick = {},
                        onWebSignInClick = {},
                        onSignOutClick = {},
                        onOpenEq = {},
                        onOpenSleepTimer = {},
                        onClearCache = {},
                        onVideoClick = {},
                        onClearHistory = {},
                        onSetAdBlocker = {},
                        onSetCosmeticFilter = {},
                        onSetHideShorts = {},
                        onSetFocusMode = {},
                        onSetPreferWeb = {},
                        onSetBackgroundPlay = {},
                        onSetAutoplayNext = {},
                        onSetEcoMode = {},
                        onSetThemeMode = {},
                        onSetLanguage = {}
                    )
                }
            }
        }

        composeRule.onNodeWithTag("you_sign_in_button").assertIsDisplayed()
        composeRule.onNodeWithTag("you_web_sign_in_button").assertIsDisplayed()
    }
}
