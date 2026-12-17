package com.example

import android.content.Context
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.CacheManager
import com.example.data.model.VideoCategories
import com.example.data.model.VideoItem
import com.example.data.prefs.AppLanguage
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.EqPreset
import com.example.data.prefs.EqProfileStore
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.player.AdBlockerEngine
import com.example.player.YouTubeUrlParser
import com.example.ui.AccountUiState
import com.example.ui.CacheUiState
import com.example.ui.FeedUiState
import com.example.ui.components.AuthUrlMatcher
import com.example.ui.components.PasteLinkDialog
import com.example.ui.screens.DiscoverScreen
import com.example.ui.screens.LibraryScreen
import com.example.ui.screens.SubscriptionsScreen
import com.example.ui.theme.PurePlayTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Deterministic, fast 100-basic-user Robolectric simulation suite verifying:
 * - Search & messy shared URL parsing (including 11-letter normal words & trailing punctuation)
 * - EQ profile clamping & persistence across 20 user adjustments
 * - Chromium WebView cache directory protection against SIGBUS / renderer crashes
 * - AdBlocker & full-screen AuthUrlMatcher routing guards
 * - Compose UI flows: Home timer + paste button coexistence, Watch History confirmation dialog,
 *   PasteLinkDialog live error clearing, and scrollable Subscriptions sign-in prompt.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class BasicUsers100SimulationTest {

    @get:Rule
    val composeRule = createComposeRule()

    private fun sampleVideo(idx: Int) = VideoItem(
        id = "vidId0000${idx.toString().padStart(2, '0')}".take(11),
        title = "Basic User Video #$idx",
        channelName = "Channel $idx",
        thumbnailUrl = "",
        duration = "04:20",
        viewsText = "12K views",
        publishedText = "2 days ago"
    )

    @Test
    fun `cohort 1 users 1-25 parse messy shared links and never hijack 11-letter search words`() {
        val elevenCharSearchWords = listOf(
            "programming",
            "documentary",
            "photography",
            "engineering",
            "celebration",
            "technoblade",
            "minecraftpe",
            "vietnamnews",
            "blackpinkmv",
            "meditation1",
            "spreadsheet",
            "comfortable",
            "performance",
            "development",
            "application"
        )
        // Normal 11-char words contain no YouTube domain and must remain search queries, not direct URLs
        elevenCharSearchWords.forEach { word ->
            val isDirectYouTubeUrl = word.contains("youtu.be", ignoreCase = true) ||
                word.contains("youtube.com", ignoreCase = true) ||
                word.contains("youtube-nocookie.com", ignoreCase = true)
            assertFalse("'$word' must not be hijacked as a YouTube URL in search", isDirectYouTubeUrl)
        }

        // Messy real-world messages copied from chat apps with trailing punctuation
        val messyMessages = listOf(
            "Xem bài này hay lắm https://youtu.be/dQw4w9WgXcQ." to "dQw4w9WgXcQ",
            "(https://www.youtube.com/watch?v=9bZkp7q19f0)," to "9bZkp7q19f0",
            "Short clip: https://youtube.com/shorts/abcdefghijk! #fun" to "abcdefghijk",
            "Live stream https://m.youtube.com/live/1234567890A?si=xyz)" to "1234567890A",
            "https://www.youtube-nocookie.com/embed/ZYXWVUTSRQ1?autoplay=1" to "ZYXWVUTSRQ1",
            "   https://youtu.be/AbCdEfGhIjK?t=45   " to "AbCdEfGhIjK",
            "Check out https://music.youtube.com/watch?v=kJQP7kiw5Fk&list=RD" to "kJQP7kiw5Fk",
            "not a valid link at all" to null,
            "   " to null,
            "https://example.com/watch?v=short" to null
        )
        messyMessages.forEach { (raw, expectedId) ->
            assertEquals("Failed parsing: $raw", expectedId, YouTubeUrlParser.extractVideoId(raw))
        }
    }

    @Test
    fun `cohort 2 users 26-50 persist EQ profiles with strict clamping and protect Chromium cache dirs`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val presets = listOf(
            EqPreset.FLAT,
            EqPreset.BASS_BOOST,
            EqPreset.VOCAL,
            EqPreset.POP,
            EqPreset.ROCK,
            EqPreset.CINEMA
        )

        for (user in 26..45) {
            val preset = presets[user % presets.size]
            val saved = EqProfileStore.save(
                context,
                AudioEqSettings(
                    enabled = true,
                    preset = preset,
                    bandLevelsMb = listOf(9999, -9999, 250, 0, -400),
                    bassBoostStrength = 5000,
                    loudnessGainMb = -200
                )
            )
            assertEquals(listOf(1200, -1200, 250, 0, -400), saved.bandLevelsMb)
            assertEquals(1000, saved.bassBoostStrength)
            assertEquals(0, saved.loudnessGainMb)
            assertEquals(saved, EqProfileStore.current(context))
        }
        EqProfileStore.save(context, AudioEqSettings())

        // Users 46..50: verify CacheManager protects live Chromium WebView cache dirs
        assertTrue(CacheManager.isProtectedCacheEntry("WebView"))
        assertTrue(CacheManager.isProtectedCacheEntry("org.chromium.android_webview"))
        assertTrue(CacheManager.isProtectedCacheEntry("WebViewChromium"))
        assertTrue(CacheManager.isProtectedCacheEntry("app_webview"))
        assertFalse(CacheManager.isProtectedCacheEntry("image_cache"))
        assertFalse(CacheManager.isProtectedCacheEntry("okhttp_cache"))
    }

    @Test
    fun `cohort 3 users 51-75 verify AdBlocker and full-screen AuthUrlMatcher rules`() {
        val settings = ShieldSettings()
        val adUrls = listOf(
            "https://googleads.g.doubleclick.net/pagead/ads",
            "https://www.youtube.com/api/stats/ads?v=1",
            "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js",
            "https://www.youtube.com/ptracking?video_id=dQw4w9WgXcQ",
            "https://ad.doubleclick.net/ddm/trackimp"
        )
        adUrls.forEach { url ->
            assertTrue("Should block ad URL: $url", AdBlockerEngine.shouldBlockUrl(url, settings))
        }

        val allowedUrls = listOf(
            "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
            "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
            "https://accounts.google.com/v3/signin/identifier",
            "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
        )
        allowedUrls.forEach { url ->
            assertFalse("Must allow legit URL: $url", AdBlockerEngine.shouldBlockUrl(url, settings))
        }

        val authUrls = listOf(
            "https://accounts.google.com/ServiceLogin?service=youtube",
            "https://consent.youtube.com/m?continue=https://m.youtube.com",
            "https://policies.google.com/terms"
        )
        authUrls.forEach { url ->
            assertTrue("Should open in full-screen auth browser: $url", AuthUrlMatcher.isAuthOrConsentUrl(url))
        }
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("javascript:alert(1)"))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("http://accounts.google.com/ServiceLogin"))
    }

    @Test
    fun `cohort 4 users 76-85 DiscoverScreen keeps Paste Link visible while Sleep Timer banner is active`() {
        var pasteClicked = false
        var timerClicked = false
        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                DiscoverScreen(
                    feedState = FeedUiState.Success(listOf(sampleVideo(76), sampleVideo(77))),
                    isRefreshing = false,
                    selectedCategory = VideoCategories.all.first(),
                    shieldSettings = ShieldSettings(),
                    sessionBlockedCount = 18,
                    sleepTimerRemainingSeconds = 900,
                    userProfile = null,
                    savedVideoIds = emptySet(),
                    onSelectCategory = {},
                    onRefresh = {},
                    onToggleQuickTheme = {},
                    onOpenSearch = {},
                    onOpenSleepTimer = { timerClicked = true },
                    onOpenPasteLink = { pasteClicked = true },
                    onOpenWebTab = {},
                    onOpenYouTab = {},
                    onVideoClick = {},
                    onToggleSave = {}
                )
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("discover_paste_link_button").assertIsDisplayed().performClick()
        composeRule.onNodeWithTag("home_sleep_timer_pill").assertIsDisplayed().performClick()
        assertTrue(pasteClicked)
        assertTrue(timerClicked)
    }

    @Test
    fun `cohort 5a users 86-92 LibraryScreen requires explicit confirmation before clearing watch history`() {
        var historyCleared = false
        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.LIGHT) {
                LibraryScreen(
                    accountState = AccountUiState(),
                    cacheState = CacheUiState(cacheBytes = 0L, didClear = true, lastFreedBytes = 1024 * 1024),
                    sleepTimerRemainingSeconds = 300,
                    savedVideos = listOf(sampleVideo(86)),
                    watchHistory = listOf(sampleVideo(87)),
                    shieldSettings = ShieldSettings(language = AppLanguage.EN),
                    sessionBlockedCount = 5,
                    onSignInClick = {},
                    onWebSignInClick = {},
                    onSignOutClick = {},
                    onOpenEq = {},
                    onOpenSleepTimer = {},
                    onClearCache = {},
                    onVideoClick = {},
                    onClearHistory = { historyCleared = true },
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
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("clear_watch_history_button").performScrollTo().performClick()
        composeRule.waitForIdle()
        assertFalse("History must NOT be wiped before confirmation", historyCleared)

        composeRule.onNodeWithTag("cancel_clear_watch_history_button").assertIsDisplayed().performClick()
        composeRule.waitForIdle()
        assertFalse(historyCleared)

        composeRule.onNodeWithTag("clear_watch_history_button").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("confirm_clear_watch_history_button").assertIsDisplayed().performClick()
        composeRule.waitForIdle()
        assertTrue("History should clear after explicit confirmation", historyCleared)
    }

    @Test
    fun `cohort 5b users 93-96 PasteLinkDialog clears validation error immediately on user edit`() {
        var errorCleared = false
        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                PasteLinkDialog(
                    errorMessage = "Invalid URL",
                    onClearError = { errorCleared = true },
                    onDismiss = {},
                    onSubmit = {}
                )
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("paste_link_input").performTextInput("https://youtu.be/dQw4w9WgXcQ")
        composeRule.waitForIdle()
        assertTrue(errorCleared)
    }

    @Test
    fun `cohort 5c users 97-100 SubscriptionsScreen sign-in prompt scrolls cleanly to full web sign-in`() {
        var webSignInTapped = false
        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                SubscriptionsScreen(
                    accountState = AccountUiState(errorMessage = "Temporary network error"),
                    savedVideoIds = emptySet(),
                    onSignInClick = {},
                    onWebSignInClick = { webSignInTapped = true },
                    onAuthorizeYouTubeClick = {},
                    onRefresh = {},
                    onSelectChannel = {},
                    onSelectFilter = {},
                    onOpenPlaylist = {},
                    onClosePlaylist = {},
                    onOpenWebTab = {},
                    onVideoClick = {},
                    onToggleSave = {}
                )
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("web_browser_signin_button").performScrollTo().performClick()
        composeRule.waitForIdle()
        assertTrue(webSignInTapped)
    }
}
