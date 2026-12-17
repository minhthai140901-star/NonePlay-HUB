package com.example

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import com.example.auth.GoogleYouTubeAuthManager
import com.example.data.model.SubscribedChannel
import com.example.data.model.VideoItem
import com.example.data.model.YouTubePlaylist
import com.example.data.model.YouTubeUserProfile
import com.example.data.prefs.ShieldSettings
import com.example.data.prefs.ThemeMode
import com.example.data.remote.YouTubeAccountApiRepository
import com.example.ui.AccountUiState
import com.example.ui.CacheUiState
import com.example.ui.SubscriptionFilter
import com.example.ui.screens.LibraryScreen
import com.example.ui.screens.SubscriptionsScreen
import com.example.ui.theme.PurePlayTheme
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class YouTubeAccountWebSessionTest {

    @get:Rule
    val composeRule = createComposeRule()

    private val repo = YouTubeAccountApiRepository()

    @Test
    fun authManager_buildsDeterministicSapisidHashAndFiltersDeletedCookies() {
        val creds = GoogleYouTubeAuthManager.buildSessionCredentialsFromCookieStrings(
            cookieStrings = listOf(
                "PREF=tz=Asia.Ho_Chi_Minh; SAPISID=deleted",
                "SAPISID=test_sapisid_value_123; __Secure-1PAPISID=p1_secret_456; __Secure-3PAPISID=p3_secret_789; SID=session_id_abc123"
            ),
            timestampSeconds = 1_700_000_000L,
            origin = "https://www.youtube.com"
        )

        assertNotNull(creds)
        assertTrue(creds!!.cookieHeader.contains("SAPISID=test_sapisid_value_123"))
        assertFalse(creds.cookieHeader.contains("SAPISID=deleted"))
        assertTrue(creds.authorizationHeader.contains("SAPISIDHASH 1700000000_"))
        assertTrue(creds.authorizationHeader.contains("SAPISID1PHASH 1700000000_"))
        assertTrue(creds.authorizationHeader.contains("SAPISID3PHASH 1700000000_"))

        // Guest cookies without auth tokens must return null
        val guestCreds = GoogleYouTubeAuthManager.buildSessionCredentialsFromCookieStrings(
            cookieStrings = listOf("PREF=hl=vi; VISITOR_INFO1_LIVE=abcdef123456"),
            timestampSeconds = 1_700_000_000L
        )
        assertNull(guestCreds)
    }

    @Test
    fun authManager_distinguishesCancellationFromConsoleRegistrationErrors() {
        assertTrue(GoogleYouTubeAuthManager.isCancellationError(IllegalStateException("16: User canceled")))
        assertTrue(GoogleYouTubeAuthManager.isCancellationError(IllegalStateException("Bạn đã hủy đăng nhập")))
        assertFalse(GoogleYouTubeAuthManager.isCancellationError(IllegalStateException("10: DEVELOPER_ERROR")))

        assertTrue(GoogleYouTubeAuthManager.isApiConsoleUnregisteredError(IllegalStateException("10: DEVELOPER_ERROR")))
        assertTrue(GoogleYouTubeAuthManager.isApiConsoleUnregisteredError(IllegalStateException("12500: SIGN_IN_FAILED")))
        assertTrue(GoogleYouTubeAuthManager.isApiConsoleUnregisteredError(IllegalStateException("28444: UNREGISTERED_ON_API_CONSOLE")))
        assertFalse(GoogleYouTubeAuthManager.isApiConsoleUnregisteredError(IllegalStateException("16: User canceled")))
    }

    @Test
    fun repository_parsesWebSessionProfileChannelsVideosAndPlaylists() {
        val profileJson = JSONObject(
            """
            {
              "actions": [{
                "openPopupAction": {
                  "popup": {
                    "multiPageMenuRenderer": {
                      "header": {
                        "activeAccountHeaderRenderer": {
                          "accountName": { "simpleText": "Minh Nguyen" },
                          "email": { "simpleText": "minh.nguyen@gmail.com" },
                          "channelHandle": { "simpleText": "@minhnguyen" },
                          "accountPhoto": {
                            "thumbnails": [{ "url": "//yt3.ggpht.com/avatar_high=s176" }]
                          }
                        }
                      }
                    }
                  }
                }
              }]
            }
            """.trimIndent()
        )

        val profile = repo.parseWebSessionProfile(profileJson)
        assertNotNull(profile)
        assertEquals("Minh Nguyen", profile!!.displayName)
        assertEquals("minh.nguyen@gmail.com", profile.email)
        assertEquals("https://yt3.ggpht.com/avatar_high=s176", profile.avatarUrl)

        val channelsJson = JSONObject(
            """
            {
              "items": [
                {
                  "channelRenderer": {
                    "channelId": "UC1234567890abcdefghij",
                    "title": { "simpleText": "VTV24" },
                    "thumbnail": { "thumbnails": [{ "url": "//yt3.ggpht.com/vtv24.jpg" }] }
                  }
                },
                {
                  "guideEntryRenderer": {
                    "formattedTitle": { "simpleText": "Fireship" },
                    "navigationEndpoint": { "browseEndpoint": { "browseId": "UCsBjURrPoezykLs9EqgamOA" } },
                    "thumbnail": { "thumbnails": [{ "url": "https://yt3.ggpht.com/fireship.jpg" }] }
                  }
                }
              ]
            }
            """.trimIndent()
        )
        val channels = repo.parseWebSessionSubscribedChannels(channelsJson)
        assertEquals(2, channels.size)
        assertEquals("VTV24", channels[0].title)
        assertEquals("https://yt3.ggpht.com/vtv24.jpg", channels[0].thumbnailUrl)
        assertEquals("Fireship", channels[1].title)

        val videosJson = JSONObject(
            """
            {
              "contents": [
                {
                  "videoRenderer": {
                    "videoId": "dQw4w9WgXcQ",
                    "title": { "runs": [{ "text": "Classic Video Title" }] },
                    "ownerText": { "runs": [{ "text": "Music Channel" }] },
                    "lengthText": { "simpleText": "3:33" },
                    "shortViewCountText": { "simpleText": "1.2M views" }
                  }
                },
                {
                  "lockupViewModel": {
                    "contentType": "LOCKUP_CONTENT_TYPE_VIDEO",
                    "contentId": "jfKfPfyJRdk",
                    "metadata": {
                      "lockupMetadataViewModel": {
                        "title": { "content": "Modern Lockup Stream" },
                        "metadata": {
                          "contentMetadataViewModel": {
                            "metadataRows": [
                              { "metadataParts": [{ "text": { "content": "Lofi Girl" } }] },
                              { "metadataParts": [{ "text": { "content": "25K watching" } }] }
                            ]
                          }
                        }
                      }
                    }
                  }
                }
              ]
            }
            """.trimIndent()
        )
        val videos = repo.parseWebSessionVideos(videosJson)
        assertEquals(2, videos.size)
        assertEquals("dQw4w9WgXcQ", videos[0].id)
        assertEquals("Classic Video Title", videos[0].title)
        assertEquals("jfKfPfyJRdk", videos[1].id)
        assertEquals("Modern Lockup Stream", videos[1].title)
        assertEquals("Lofi Girl", videos[1].channelName)

        val playlistsJson = JSONObject(
            """
            {
              "contents": [
                {
                  "playlistRenderer": {
                    "playlistId": "PL_CLASSIC_1",
                    "title": { "simpleText": "Nhạc tập trung" },
                    "videoCount": "14"
                  }
                },
                {
                  "lockupViewModel": {
                    "contentType": "LOCKUP_CONTENT_TYPE_PLAYLIST",
                    "contentId": "PL_LOCKUP_2",
                    "metadata": {
                      "lockupMetadataViewModel": {
                        "title": { "content": "Saved Tech Talks" }
                      }
                    },
                    "contentImage": {
                      "collectionThumbnailViewModel": {
                        "primaryThumbnail": {
                          "thumbnailViewModel": {
                            "image": { "sources": [{ "url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" }] },
                            "overlays": [{ "thumbnailBadgeViewModel": { "text": "27 videos" } }]
                          }
                        }
                      }
                    }
                  }
                }
              ]
            }
            """.trimIndent()
        )
        val playlists = repo.parseWebSessionPlaylists(playlistsJson)
        assertEquals(2, playlists.size)
        assertEquals("PL_CLASSIC_1", playlists[0].playlistId)
        assertEquals(14, playlists[0].itemCount)
        assertEquals("PL_LOCKUP_2", playlists[1].playlistId)
        assertEquals(27, playlists[1].itemCount)
    }

    @Test
    fun repository_enforcesStrictEndpointAllowlistsForCredentials() {
        assertTrue(repo.isAuthorizedGoogleApiEndpoint("https://www.googleapis.com/oauth2/v3/userinfo"))
        assertTrue(repo.isAuthorizedGoogleApiEndpoint("https://www.googleapis.com/youtube/v3/subscriptions?mine=true"))
        assertFalse(repo.isAuthorizedGoogleApiEndpoint("https://evil.example.com/youtube/v3/subscriptions"))
        assertFalse(repo.isAuthorizedGoogleApiEndpoint("http://www.googleapis.com/oauth2/v3/userinfo"))

        assertTrue(repo.isAuthorizedWebYouTubeEndpoint("https://www.youtube.com/youtubei/v1/account/account_menu?prettyPrint=false"))
        assertTrue(repo.isAuthorizedWebYouTubeEndpoint("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false"))
        assertFalse(repo.isAuthorizedWebYouTubeEndpoint("https://evil.youtube.com.attacker.net/youtubei/v1/browse"))
        assertFalse(repo.isAuthorizedWebYouTubeEndpoint("http://www.youtube.com/youtubei/v1/browse"))
    }

    @Test
    fun libraryScreen_displaysSignedInAccountInfoAndRefreshAction() {
        var refreshClicks = 0
        var signOutClicks = 0
        val signedInState = AccountUiState(
            isSignedIn = true,
            hasYouTubeAccess = true,
            hasWebYouTubeSession = true,
            profile = YouTubeUserProfile(
                displayName = "Lan Anh",
                email = "lananh@gmail.com",
                channelTitle = "Lan Anh Channel"
            ),
            subscriptions = listOf(SubscribedChannel("UC1234567890abcdefghij", "Tech Daily", "")),
            playlists = listOf(YouTubePlaylist("PL1", "Favorites", "", 8))
        )

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                LibraryScreen(
                    accountState = signedInState,
                    cacheState = CacheUiState(),
                    sleepTimerRemainingSeconds = null,
                    savedVideos = emptyList(),
                    watchHistory = emptyList(),
                    shieldSettings = ShieldSettings(),
                    sessionBlockedCount = 0,
                    onSignInClick = {},
                    onWebSignInClick = {},
                    onSignOutClick = { signOutClicks += 1 },
                    onRefreshAccount = { refreshClicks += 1 },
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

        composeRule.onNodeWithTag("you_account_name").assertIsDisplayed()
        composeRule.onNodeWithText("Lan Anh Channel").assertIsDisplayed()
        composeRule.onNodeWithText("lananh@gmail.com").assertIsDisplayed()
        assertEquals(0, composeRule.onAllNodesWithTag("you_sign_in_button").fetchSemanticsNodes().size)

        composeRule.onNodeWithTag("you_refresh_account_button").assertIsDisplayed().performClick()
        composeRule.onNodeWithTag("you_sign_out_button").assertIsDisplayed().performClick()
        assertEquals(1, refreshClicks)
        assertEquals(1, signOutClicks)
    }

    @Test
    fun subscriptionsScreen_showsLoadingBeforeGuestPromptAndRendersSyncedFeed() {
        // 1. Loading state must NOT flash the guest login prompt even before isSignedIn flips to true
        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                SubscriptionsScreen(
                    accountState = AccountUiState(
                        isSignedIn = false,
                        hasYouTubeAccess = false,
                        isLoadingData = true
                    ),
                    savedVideoIds = emptySet(),
                    onSignInClick = {},
                    onWebSignInClick = {},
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

        composeRule.onNodeWithTag("subscriptions_loading_state").assertIsDisplayed()
        assertEquals(0, composeRule.onAllNodesWithTag("google_youtube_signin_button").fetchSemanticsNodes().size)
    }

    @Test
    fun subscriptionsScreen_displaysSignedInAccountAndSubscribedVideos() {
        val state = AccountUiState(
            isSignedIn = true,
            hasYouTubeAccess = true,
            hasWebYouTubeSession = true,
            profile = YouTubeUserProfile(
                displayName = "Minh Nguyen",
                email = "minh@gmail.com",
                channelTitle = "Minh Nguyen"
            ),
            subscriptions = listOf(SubscribedChannel("UC1234567890abcdefghij", "Fireship", "")),
            channelFeedVideos = listOf(
                VideoItem("dQw4w9WgXcQ", "Subscribed Latest Upload", "Fireship", "4:12")
            ),
            selectedFilter = SubscriptionFilter.FEED
        )

        composeRule.setContent {
            PurePlayTheme(themeMode = ThemeMode.DARK) {
                SubscriptionsScreen(
                    accountState = state,
                    savedVideoIds = emptySet(),
                    onSignInClick = {},
                    onWebSignInClick = {},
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

        composeRule.onNodeWithTag("subscriptions_account_strip").assertIsDisplayed()
        composeRule.onNodeWithText("Minh Nguyen").assertIsDisplayed()
        composeRule.onNodeWithText("Subscribed Latest Upload").assertIsDisplayed()
        assertEquals(0, composeRule.onAllNodesWithTag("google_youtube_signin_button").fetchSemanticsNodes().size)
    }
}
