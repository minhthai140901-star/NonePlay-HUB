package com.example

import com.example.data.local.CacheManager
import com.example.data.remote.YouTubeAccountApiRepository
import com.example.data.remote.YouTubeDiscoveryRepository
import com.example.player.BackgroundPlaybackService
import com.example.player.YouTubeUrlParser
import com.example.ui.components.AuthUrlMatcher
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.nio.file.Files

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SecurityHardeningTest {

    @Test
    fun authBrowser_blocksPhishingOpenRedirectsAndUserinfoSpoofing() {
        // Trusted Google/YouTube auth & account URLs are allowed
        assertTrue(AuthUrlMatcher.isTrustedAuthBrowserUrl(AuthUrlMatcher.DEFAULT_YOUTUBE_WEB_SIGNIN_URL))
        assertTrue(AuthUrlMatcher.isTrustedAuthBrowserUrl("https://accounts.google.com/v3/signin/identifier"))
        assertTrue(AuthUrlMatcher.isTrustedAuthBrowserUrl("https://accounts.google.com.vn/ServiceLogin?service=youtube"))
        assertTrue(AuthUrlMatcher.isTrustedAuthBrowserUrl("https://accounts.youtube.com/accounts/CheckConnection"))
        assertTrue(AuthUrlMatcher.isTrustedAuthBrowserUrl("https://m.youtube.com/"))

        // Phishing, subdomain lookalikes, userinfo smuggling, cleartext HTTP, and dangerous schemes are blocked
        assertFalse(AuthUrlMatcher.isTrustedAuthBrowserUrl("https://evil.example/login"))
        assertFalse(AuthUrlMatcher.isTrustedAuthBrowserUrl("https://accounts.google.com.evil.example/signin"))
        assertFalse(AuthUrlMatcher.isTrustedAuthBrowserUrl("https://accounts.google.com@evil.example/signin"))
        assertFalse(AuthUrlMatcher.isTrustedAuthBrowserUrl("http://accounts.google.com/ServiceLogin"))
        assertFalse(AuthUrlMatcher.isTrustedAuthBrowserUrl("javascript:alert(1)"))
        assertFalse(AuthUrlMatcher.isTrustedAuthBrowserUrl("file:///data/data/com.aistudio.pureplay.vqnxrt/app_webview/Default/Cookies"))
        assertFalse(AuthUrlMatcher.isTrustedAuthBrowserUrl("intent://evil.example#Intent;scheme=https;end"))

        // Untrusted initial URL falls back safely to official Google Sign-In URL
        assertEquals(
            AuthUrlMatcher.DEFAULT_YOUTUBE_WEB_SIGNIN_URL,
            AuthUrlMatcher.sanitizeAuthBrowserUrl("https://accounts.google.com.evil.example/phish")
        )
    }

    @Test
    fun webYouTubeAndVideoPlayer_enforceHttpsAndStrictDomainAllowlist() {
        assertTrue(AuthUrlMatcher.isTrustedWebYouTubeUrl("https://m.youtube.com/watch?v=M7lc1UVf-VE"))
        assertTrue(AuthUrlMatcher.isTrustedWebYouTubeUrl("https://www.youtube.com/channel/UCSJ4gkVC6NrvII8umztf0Ow"))
        assertTrue(AuthUrlMatcher.isAllowedVideoPlayerUrl("https://www.youtube.com/embed/M7lc1UVf-VE"))

        // Reject cleartext HTTP, arbitrary third-party sites, and userinfo spoofing
        assertFalse(AuthUrlMatcher.isTrustedWebYouTubeUrl("http://m.youtube.com/watch?v=M7lc1UVf-VE"))
        assertFalse(AuthUrlMatcher.isAllowedVideoPlayerUrl("http://www.youtube.com/embed/M7lc1UVf-VE"))
        assertFalse(AuthUrlMatcher.isTrustedWebYouTubeUrl("https://evil.example/steal-bridge"))
        assertFalse(AuthUrlMatcher.isTrustedWebYouTubeUrl("https://m.youtube.com@evil.example/watch"))
        assertFalse(AuthUrlMatcher.isTrustedWebYouTubeUrl("https://youtube.com.attacker.net/watch"))
        assertFalse(AuthUrlMatcher.isTrustedWebYouTubeUrl("file:///etc/hosts"))
        assertFalse(AuthUrlMatcher.isPolicyOrHelpUrl("http://policies.google.com/privacy"))
    }

    @Test
    fun videoIdValidation_blocksPathAndQueryInjectionPayloads() {
        assertTrue(YouTubeUrlParser.isValidVideoId("M7lc1UVf-VE"))
        assertFalse(YouTubeUrlParser.isValidVideoId("../evil?a=1"))
        assertFalse(YouTubeUrlParser.isValidVideoId("abc&foo=bar"))
        assertFalse(YouTubeUrlParser.isValidVideoId("12345/67890"))
        assertFalse(YouTubeUrlParser.isValidVideoId("short"))

        // URL builders throw IllegalArgumentException on injected 11-char IDs
        val malicious11CharId = "../x?a=1#bc"
        assertEquals(11, malicious11CharId.length)
        val embedFailed = runCatching { YouTubeUrlParser.buildCleanEmbedUrl(malicious11CharId) }.isFailure
        val watchFailed = runCatching { YouTubeUrlParser.buildMobileWatchUrl(malicious11CharId) }.isFailure
        val shareFailed = runCatching { YouTubeUrlParser.buildShareUrl(malicious11CharId) }.isFailure
        assertTrue(embedFailed && watchFailed && shareFailed)

        // Valid ID builds clean HTTPS URLs
        assertTrue(YouTubeUrlParser.buildCleanEmbedUrl("M7lc1UVf-VE").startsWith("https://www.youtube.com/embed/M7lc1UVf-VE?"))
        assertEquals("https://m.youtube.com/watch?v=M7lc1UVf-VE", YouTubeUrlParser.buildMobileWatchUrl("M7lc1UVf-VE"))
        assertEquals("https://youtu.be/M7lc1UVf-VE", YouTubeUrlParser.buildShareUrl("M7lc1UVf-VE"))

        // Oversized input does not cause catastrophic backtracking and rejects non-YouTube URLs
        val oversized = "A".repeat(100_000)
        assertNull(YouTubeUrlParser.extractVideoId(oversized))
    }

    @Test
    fun oauthApiEndpointCheck_onlyAllowsOfficialGoogleYouTubeV3Https() {
        val repo = YouTubeAccountApiRepository()
        assertTrue(repo.isAuthorizedGoogleApiEndpoint("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true"))
        assertTrue(repo.isAuthorizedGoogleApiEndpoint("https://www.googleapis.com/youtube/v3/subscriptions?mine=true"))

        assertFalse(repo.isAuthorizedGoogleApiEndpoint("http://www.googleapis.com/youtube/v3/channels"))
        assertFalse(repo.isAuthorizedGoogleApiEndpoint("https://evil.example/youtube/v3/channels"))
        assertFalse(repo.isAuthorizedGoogleApiEndpoint("https://www.googleapis.com@evil.example/youtube/v3/channels"))
        assertFalse(repo.isAuthorizedGoogleApiEndpoint("https://www.googleapis.com/other/api"))
    }

    @Test
    fun parsers_rejectMalformed11CharVideoIdsInFeedsAndSearch() {
        val accountRepo = YouTubeAccountApiRepository()
        val xmlWithBadId = """
            <feed>
              <entry>
                <yt:videoId>../x?a=1#bc</yt:videoId>
                <title>Injected</title>
                <published>2026-01-01T00:00:00Z</published>
                <author><name>Bad</name></author>
              </entry>
              <entry>
                <yt:videoId>M7lc1UVf-VE</yt:videoId>
                <title>Valid Video</title>
                <published>2026-01-02T00:00:00Z</published>
                <author><name>Google</name></author>
              </entry>
            </feed>
        """.trimIndent()
        val parsed = accountRepo.parseChannelAtomFeed(xmlWithBadId)
        assertEquals(1, parsed.size)
        assertEquals("M7lc1UVf-VE", parsed.first().id)

        val discoveryRepo = YouTubeDiscoveryRepository()
        val fakeSearchJson = JSONObject(
            """
            {
              "contents": {
                "sectionListRenderer": {
                  "contents": [
                    {
                      "itemSectionRenderer": {
                        "contents": [
                          {
                            "videoRenderer": {
                              "videoId": "../x?a=1#bc",
                              "title": { "simpleText": "Bad ID" }
                            }
                          },
                          {
                            "videoRenderer": {
                              "videoId": "M7lc1UVf-VE",
                              "title": { "simpleText": "Good Video" }
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
              }
            }
            """.trimIndent()
        )
        val searchParsed = discoveryRepo.parseSearchResults(fakeSearchJson, limit = 10)
        assertEquals(1, searchParsed.size)
        assertEquals("M7lc1UVf-VE", searchParsed.first().id)
    }

    @Test
    fun cacheManager_confinesDeletionsInsideCacheDirectory() {
        val root = Files.createTempDirectory("noneplay_cache_root").toFile()
        val outside = Files.createTempDirectory("noneplay_outside").toFile()
        try {
            val safeChild = File(root, "image_cache")
            safeChild.mkdirs()
            val escapeTarget = File(root, "../${outside.name}")
            assertTrue(CacheManager.isSafelyContainedChild(root, safeChild))
            assertFalse(CacheManager.isSafelyContainedChild(root, escapeTarget))
            assertFalse(CacheManager.isSafelyContainedChild(root, outside))
            assertTrue(CacheManager.isProtectedCacheEntry("app_webview"))
            assertTrue(CacheManager.isProtectedCacheEntry("org.chromium.android_webview"))
        } finally {
            root.deleteRecursively()
            outside.deleteRecursively()
        }
    }

    @Test
    fun backgroundService_sanitizesControlCharsAndLongTitles() {
        val dirty = "Video Title\r\nFake Line\t\u0007" + "x".repeat(250)
        val cleaned = BackgroundPlaybackService.sanitizeNotificationText(dirty)
        assertTrue(cleaned.length <= 160)
        assertFalse(cleaned.contains('\n'))
        assertFalse(cleaned.contains('\r'))
        assertFalse(cleaned.contains('\u0007'))
    }
}
