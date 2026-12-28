package com.example

import com.example.ui.components.PurePlayJsBridge
import org.junit.Assert.assertEquals
import org.junit.Test

/** The page calls these bridge methods by name; each must reach its callback exactly once. */
class PurePlayJsBridgeTest {

    private val calls = mutableListOf<String>()

    private fun bridge(trusted: Boolean) = PurePlayJsBridge(
        isTrustedOrigin = { trusted },
        onBlocked = { calls += "blocked" },
        onEnded = { calls += "ended" },
        onPlaybackChanged = { calls += "playing=$it" },
        notifyEmbedRestricted = { calls += "embedRestricted" },
        notifyNeedsWebVerification = { calls += "needsVerification" }
    )

    private fun callAll(bridge: PurePlayJsBridge) {
        bridge.onCosmeticAdSkipped()
        bridge.onVideoEnded()
        bridge.onPlaybackStateChanged(true)
        bridge.onEmbedRestricted()
        bridge.onNeedsWebVerification()
    }

    @Test
    fun `every page event reaches its callback once`() {
        callAll(bridge(trusted = true))
        assertEquals(
            listOf("blocked", "ended", "playing=true", "embedRestricted", "needsVerification"),
            calls
        )
    }

    @Test
    fun `untrusted pages reach no callback`() {
        callAll(bridge(trusted = false))
        assertEquals(emptyList<String>(), calls)
    }
}
