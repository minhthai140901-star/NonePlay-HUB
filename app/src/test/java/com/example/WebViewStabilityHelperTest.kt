package com.example

import com.example.util.WebViewStabilityHelper
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class WebViewStabilityHelperTest {

    @Before
    fun setUp() {
        WebViewStabilityHelper.resetForTesting()
    }

    @After
    fun tearDown() {
        WebViewStabilityHelper.resetForTesting()
    }

    @Test
    fun `detects emulator and missing render node environments`() {
        assertTrue(
            WebViewStabilityHelper.computeIsVirtualizedOrMissingRenderNode(
                fingerprint = "google/sdk_gphone64_x86_64/emu64xa:15/AP2A",
                hardware = "ranchu",
                model = "sdk_gphone64_x86_64",
                product = "sdk_gphone64_x86_64",
                hasRenderNode = true
            )
        )
        assertTrue(
            WebViewStabilityHelper.computeIsVirtualizedOrMissingRenderNode(
                fingerprint = "generic_x86_64/aosp/vsoc_x86_64",
                hardware = "cutf_cvm",
                model = "Cuttlefish",
                product = "cf_x86_64_phone",
                hasRenderNode = false
            )
        )
        assertTrue(
            WebViewStabilityHelper.computeIsVirtualizedOrMissingRenderNode(
                fingerprint = "samsung/dm3qxxx/dm3q:15/UP1A",
                hardware = "qcom",
                model = "SM-S918B",
                product = "dm3qxxx",
                hasRenderNode = false
            )
        )
        assertFalse(
            WebViewStabilityHelper.computeIsVirtualizedOrMissingRenderNode(
                fingerprint = "samsung/dm3qxxx/dm3q:15/UP1A",
                hardware = "qcom",
                model = "SM-S918B",
                product = "dm3qxxx",
                hasRenderNode = true
            )
        )
    }

    @Test
    fun `computes progressive recovery backoff delays`() {
        assertEquals(1000L, WebViewStabilityHelper.computeRecoveryDelayMs(1))
        assertEquals(2000L, WebViewStabilityHelper.computeRecoveryDelayMs(2))
        assertEquals(3000L, WebViewStabilityHelper.computeRecoveryDelayMs(3))
        assertEquals(3000L, WebViewStabilityHelper.computeRecoveryDelayMs(5))
    }

    @Test
    fun `selects hardware compositing on real phones and software fallback when render node is missing`() {
        assertEquals(0, WebViewStabilityHelper.getRendererCrashCount())

        // Real physical phone with GPU render node: video surface stays hardware-accelerated
        assertFalse(
            WebViewStabilityHelper.shouldUseSoftwareLayer(
                isVideoSurface = true,
                crashCount = 0,
                missingRenderNode = false,
                virtualizedEnv = false
            )
        )
        assertFalse(
            WebViewStabilityHelper.shouldUseSoftwareLayer(
                isVideoSurface = false,
                crashCount = 0,
                missingRenderNode = false,
                virtualizedEnv = false
            )
        )

        // Missing DRM render node (cloud emulator): video WebViews MUST stay LAYER_TYPE_NONE so
        // HTML5 <video> never crashes the Chromium renderer (code -1), while non-video pages use software layer.
        assertFalse(
            WebViewStabilityHelper.shouldUseSoftwareLayer(
                isVideoSurface = true,
                crashCount = 0,
                missingRenderNode = true,
                virtualizedEnv = true
            )
        )
        assertTrue(
            WebViewStabilityHelper.shouldUseSoftwareLayer(
                isVideoSurface = false,
                crashCount = 0,
                missingRenderNode = true,
                virtualizedEnv = true
            )
        )

        // After renderer crash on a real phone: non-video auth pages use software layer, video stays HW
        val count1 = WebViewStabilityHelper.recordRendererCrash()
        val count2 = WebViewStabilityHelper.recordRendererCrash()
        assertEquals(1, count1)
        assertEquals(2, count2)
        assertEquals(2, WebViewStabilityHelper.getRendererCrashCount())
        assertTrue(
            WebViewStabilityHelper.shouldUseSoftwareLayer(
                isVideoSurface = false,
                crashCount = count1,
                missingRenderNode = false,
                virtualizedEnv = false
            )
        )
        assertFalse(
            WebViewStabilityHelper.shouldUseSoftwareLayer(
                isVideoSurface = true,
                crashCount = count2,
                missingRenderNode = false,
                virtualizedEnv = false
            )
        )
    }

    @Test
    fun `caps software video quality on virtualized GPUs or post-crash while keeping real phones uncapped`() {
        assertFalse(
            WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution(
                virtualizedEnv = false,
                crashCount = 0
            )
        )
        assertTrue(
            WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution(
                virtualizedEnv = true,
                crashCount = 0
            )
        )
        assertTrue(
            WebViewStabilityHelper.shouldConstrainSoftwareVideoResolution(
                virtualizedEnv = false,
                crashCount = 1
            )
        )

        val constrainedJs = WebViewStabilityHelper.buildLowMemoryRendererGuardJs(
            constrainVideoQuality = true,
            disableWebGlAndHeavyEffects = true,
            ultraLowQuality = false
        )
        assertTrue(constrainedJs.contains("ytm-cinematic-container-renderer"))
        assertTrue(constrainedJs.contains("yt-player-quality"))
        assertTrue(constrainedJs.contains("setPlaybackQualityRange"))
        assertTrue(constrainedJs.contains("backdrop-filter: none"))
        assertTrue(constrainedJs.contains("webgl2"))
        assertTrue(constrainedJs.contains("OffscreenCanvas"))
        assertTrue(constrainedJs.contains("MediaSource.isTypeSupported"))
        assertTrue(constrainedJs.contains("mediaCapabilities.decodingInfo"))
        assertTrue(constrainedJs.contains("av01"))
        assertTrue(constrainedJs.contains("vp09"))
        assertTrue(constrainedJs.contains("vp9"))
        assertTrue(constrainedJs.contains("serviceWorker.register"))

        val flagshipJs = WebViewStabilityHelper.buildLowMemoryRendererGuardJs(
            constrainVideoQuality = false,
            disableWebGlAndHeavyEffects = false,
            ultraLowQuality = false
        )
        assertTrue(flagshipJs.contains("ytm-cinematic-container-renderer"))
        assertFalse(flagshipJs.contains("setPlaybackQualityRange"))
        assertFalse(flagshipJs.contains("webgl2"))
        assertFalse(flagshipJs.contains("av01"))
        assertFalse(flagshipJs.contains("vp09"))
    }

    @Test
    fun `prefers lightweight embed and caps auto-recovery on missing render node environments`() {
        assertTrue(WebViewStabilityHelper.shouldPreferLightweightEmbed(virtualizedEnv = true, crashCount = 0))
        assertTrue(WebViewStabilityHelper.shouldPreferLightweightEmbed(virtualizedEnv = false, crashCount = 1))
        assertFalse(WebViewStabilityHelper.shouldPreferLightweightEmbed(virtualizedEnv = false, crashCount = 0))

        assertEquals(1, WebViewStabilityHelper.maxAutoRecoveryAttempts(missingRenderNode = true, virtualizedEnv = true))
        assertEquals(2, WebViewStabilityHelper.maxAutoRecoveryAttempts(missingRenderNode = false, virtualizedEnv = false))

        assertTrue(
            WebViewStabilityHelper.shouldBlockResourceForStability(
                url = "https://m.youtube.com/sw.js",
                restrictHeavyResources = true
            )
        )
        assertTrue(
            WebViewStabilityHelper.shouldBlockResourceForStability(
                url = "https://i.ytimg.com/an_webp/abc12345678/mqdefault_6s.webp",
                restrictHeavyResources = true
            )
        )
        assertFalse(
            WebViewStabilityHelper.shouldBlockResourceForStability(
                url = "https://rr3---sn-ab5l6nzy.googlevideo.com/videoplayback?id=123",
                restrictHeavyResources = true
            )
        )
        assertTrue(
            WebViewStabilityHelper.shouldBlockResourceForStability(
                url = "https://www.youtube.com/youtubei/v1/log_event?alt=json",
                restrictHeavyResources = true
            )
        )
        assertTrue(
            WebViewStabilityHelper.shouldBlockResourceForStability(
                url = "https://www.youtube.com/live_chat?v=abc12345678",
                restrictHeavyResources = true,
                isEmbeddedPlayerWebView = true
            )
        )
        assertFalse(
            WebViewStabilityHelper.shouldBlockResourceForStability(
                url = "https://www.youtube.com/live_chat?v=abc12345678",
                restrictHeavyResources = true,
                isEmbeddedPlayerWebView = false
            )
        )
        assertFalse(
            WebViewStabilityHelper.shouldBlockResourceForStability(
                url = "https://m.youtube.com/sw.js",
                restrictHeavyResources = false
            )
        )
    }

    @Test
    fun `detects API console unregistered auth errors and hides raw developer status strings`() {
        val rawApiError = IllegalStateException("8: [8] Unknown error [status=UNREGISTERED_ON_API_CONSOLE].")
        assertTrue(com.example.auth.GoogleYouTubeAuthManager.isApiConsoleUnregisteredError(rawApiError))
        val friendlyVi = com.example.auth.GoogleYouTubeAuthManager.toUserFriendlyAuthError(rawApiError, "vi")
        assertFalse(friendlyVi.contains("UNREGISTERED_ON_API_CONSOLE"))
        assertFalse(friendlyVi.contains("Unknown error"))
    }

    @Test
    fun `purges only unsigned variations_seed files while preserving cookies and profile data`() {
        val tempDir = kotlin.io.path.createTempDirectory("noneplay_webview_test").toFile()
        try {
            val seed = java.io.File(tempDir, "variations_seed").apply { writeText("unsigned") }
            val seedNew = java.io.File(tempDir, "variations_seed_new").apply { writeText("unsigned") }
            val cookies = java.io.File(tempDir, "Cookies").apply { writeText("keep") }

            val removed = WebViewStabilityHelper.purgeVariationsSeedFilesInDir(tempDir)
            assertEquals(2, removed)
            assertFalse(seed.exists())
            assertFalse(seedNew.exists())
            assertTrue(cookies.exists())
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `detects Cuttlefish ARM64 and emulator device descriptors`() {
        assertTrue(
            WebViewStabilityHelper.isEmulatorBuild(
                fingerprint = "google/aosp_cf_arm64_phone/vsoc_arm64:15/AP2A",
                hardware = "cutf_cvm",
                model = "Cuttlefish arm64",
                product = "cf_arm64_phone",
                device = "vsoc_arm64"
            )
        )
    }

    @Test
    fun `maintains bounded previous video stack without self-duplicates`() {
        val v1 = com.example.data.model.VideoItem("aaaaaaaaaaa", "First", "Ch1")
        val v2 = com.example.data.model.VideoItem("bbbbbbbbbbb", "Second", "Ch2")
        val v3 = com.example.data.model.VideoItem("ccccccccccc", "Third", "Ch3")

        val stackAfterV1 = com.example.ui.PurePlayViewModel.pushPreviousVideo(emptyList(), null, v1.id)
        assertTrue(stackAfterV1.isEmpty())

        // Re-selecting same active video does not push duplicate
        val stackSame = com.example.ui.PurePlayViewModel.pushPreviousVideo(stackAfterV1, v1, v1.id)
        assertTrue(stackSame.isEmpty())

        // Navigating v1 -> v2 -> v3 pushes [v1, v2]
        val stackAfterV2 = com.example.ui.PurePlayViewModel.pushPreviousVideo(stackAfterV1, v1, v2.id)
        assertEquals(listOf(v1), stackAfterV2)

        val stackAfterV3 = com.example.ui.PurePlayViewModel.pushPreviousVideo(stackAfterV2, v2, v3.id)
        assertEquals(listOf(v1, v2), stackAfterV3)
        assertTrue(com.example.ui.PlayerUiState(activeVideo = v3, previousVideos = stackAfterV3).canPlayPrevious)
        assertFalse(com.example.ui.PlayerUiState(activeVideo = v1, previousVideos = emptyList()).canPlayPrevious)
    }
}


