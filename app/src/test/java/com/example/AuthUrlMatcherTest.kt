package com.example

import com.example.ui.components.AuthUrlMatcher
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthUrlMatcherTest {

    @Test
    fun `detects Google and YouTube sign-in, consent, and policy pages over HTTPS`() {
        assertTrue(AuthUrlMatcher.isAuthOrConsentUrl(AuthUrlMatcher.DEFAULT_YOUTUBE_WEB_SIGNIN_URL))
        assertTrue(AuthUrlMatcher.isAuthOrConsentUrl("https://accounts.google.com/v3/signin/identifier"))
        assertTrue(AuthUrlMatcher.isAuthOrConsentUrl("https://consent.youtube.com/m?continue=https://m.youtube.com/"))
        assertTrue(AuthUrlMatcher.isAuthOrConsentUrl("https://policies.google.com/terms?hl=vi"))
        assertTrue(AuthUrlMatcher.isAuthOrConsentUrl("https://m.youtube.com/signin?action_handle_signin=true"))
    }

    @Test
    fun `rejects non-HTTPS schemes, spoofed domains, and normal video pages`() {
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("http://accounts.google.com/ServiceLogin"))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("https://evil-google.com/signin"))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("javascript:alert('accounts.google.com')"))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("file:///accounts.google.com"))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ"))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl(null))
        assertFalse(AuthUrlMatcher.isAuthOrConsentUrl(""))
    }

    @Test
    fun `detects return to normal YouTube content after authentication`() {
        assertTrue(AuthUrlMatcher.isReturnedToYouTubeContent("https://m.youtube.com/"))
        assertTrue(AuthUrlMatcher.isReturnedToYouTubeContent("https://www.youtube.com/feed/subscriptions"))
        assertFalse(AuthUrlMatcher.isReturnedToYouTubeContent("https://accounts.google.com/ServiceLogin"))
        assertFalse(AuthUrlMatcher.isReturnedToYouTubeContent("https://m.youtube.com/signin"))
        assertFalse(AuthUrlMatcher.isReturnedToYouTubeContent("http://m.youtube.com/"))
    }
}
