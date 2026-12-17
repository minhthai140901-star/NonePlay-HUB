package com.example

import com.example.data.local.CacheManager
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.EqPreset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ExampleUnitTest {

    @Test
    fun `CacheManager formatBytes formats zero, KB, and MB deterministically`() {
        assertEquals("0 KB", CacheManager.formatBytes(0L))
        assertEquals("0 KB", CacheManager.formatBytes(-50L))
        assertEquals("1 KB", CacheManager.formatBytes(512L))
        assertEquals("256 KB", CacheManager.formatBytes(256L * 1024L))
        assertEquals("2.5 MB", CacheManager.formatBytes((2.5 * 1024 * 1024).toLong()))
    }

    @Test
    fun `AudioEqSettings presets provide valid 5-band millibel curves`() {
        EqPreset.entries.forEach { preset ->
            assertEquals("Preset ${preset.name} must define 5 bands", 5, preset.bandsMb.size)
            preset.bandsMb.forEach { mb ->
                assertTrue("Band $mb out of range", mb in -1200..1200)
            }
            assertTrue("Bass ${preset.defaultBass} out of range", preset.defaultBass in 0..1000)
        }
        val defaults = AudioEqSettings()
        assertEquals(EqPreset.FLAT, defaults.preset)
        assertEquals(5, defaults.bandLevelsMb.size)
    }
}
