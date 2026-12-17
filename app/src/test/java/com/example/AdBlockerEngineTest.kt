package com.example

import com.example.data.prefs.ShieldSettings
import com.example.player.AdBlockerEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AdBlockerEngineTest {

    private val defaultEnabled = ShieldSettings(adBlockerEnabled = true)
    private val disabled = ShieldSettings(adBlockerEnabled = false)

    @Test
    fun `blocks ad hosts, subdomains, and youtube ad endpoints`() {
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js", defaultEnabled))
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://googleads.g.doubleclick.net/pagead/viewthroughconversion", defaultEnabled))
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://custom.sub.doubleclick.net/pixel", defaultEnabled))
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://www.youtube.com/youtubei/v1/player/ad_break?key=abc", defaultEnabled))
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://m.youtube.com/api/stats/ads?cpn=xyz", defaultEnabled))
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://rr1---sn.googlevideo.com/videoplayback?id=1&oad=1", defaultEnabled))
        assertTrue(AdBlockerEngine.shouldBlockUrl("https://rr1---sn.googlevideo.com/videoplayback?ctier=L&id=2", defaultEnabled))
    }

    @Test
    fun `allows clean video streams, thumbnails, fonts, and normal pages`() {
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg", defaultEnabled))
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://fonts.gstatic.com/s/spacegrotesk/v1.woff2", defaultEnabled))
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://rr1---sn.googlevideo.com/videoplayback?expire=12345&itag=251", defaultEnabled))
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ", defaultEnabled))
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", defaultEnabled))
    }

    @Test
    fun `respects adBlockerEnabled toggle`() {
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://doubleclick.net/ad", disabled))
        assertFalse(AdBlockerEngine.shouldBlockUrl("https://www.youtube.com/youtubei/v1/player/ad_break", disabled))
    }

    @Test
    fun `cosmetic filter js returns empty when all filters off and adapts debounce for eco mode`() {
        val allOff = ShieldSettings(
            cosmeticFilterEnabled = false,
            hideShorts = false,
            focusMode = false
        )
        assertEquals("", AdBlockerEngine.buildCosmeticFilterJs(allOff))

        val normalJs = AdBlockerEngine.buildCosmeticFilterJs(
            ShieldSettings(cosmeticFilterEnabled = true, hideShorts = true, ecoModeEnabled = false)
        )
        val ecoJs = AdBlockerEngine.buildCosmeticFilterJs(
            ShieldSettings(cosmeticFilterEnabled = true, hideShorts = true, ecoModeEnabled = true)
        )
        assertTrue(normalJs.contains("450"))
        assertTrue(normalJs.contains("2200"))
        assertTrue(ecoJs.contains("800"))
        assertTrue(ecoJs.contains("3500"))
        assertTrue(normalJs.contains("document.hidden"))
        assertFalse(normalJs.contains(":has("))
    }
}
