package com.example.player

import android.content.Context
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.EqProfileStore

/**
 * Process-wide AudioFX controller bound to the NonePlay application.
 *
 * - Automatically restores and attaches the user's saved EQ profile whenever NonePlay enters the
 *   foreground or plays audio (both in the Clean Player and Web YT tab).
 * - Immediately reflects live EQ edits without resetting on relaunch.
 * - Cleanly releases hardware DSP sessions only when EQ is turned OFF or when the app goes to
 *   the background without active background playback, then seamlessly re-applies on resume.
 */
object AppAudioEqualizerManager {

    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null
    private var loudnessEnhancer: LoudnessEnhancer? = null
    private var initialized = false
    private var isAppForeground = false
    private var isBackgroundPlaybackActive = false
    private var lastApplied: AudioEqSettings? = null

    @Synchronized
    fun onAppStart(context: Context) {
        val saved = EqProfileStore.init(context)
        isAppForeground = true
        syncDsp(saved, forceReapply = true)
    }

    @Synchronized
    fun onActivityResume(context: Context) {
        val saved = EqProfileStore.current(context)
        isAppForeground = true
        syncDsp(saved, forceReapply = true)
    }

    @Synchronized
    fun onActivityStop(context: Context) {
        isAppForeground = false
        val saved = EqProfileStore.current(context)
        syncDsp(saved, forceReapply = false)
    }

    @Synchronized
    fun setBackgroundPlaybackActive(context: Context, active: Boolean) {
        isBackgroundPlaybackActive = active
        val saved = EqProfileStore.current(context)
        syncDsp(saved, forceReapply = active)
    }

    @Synchronized
    fun applySettings(settings: AudioEqSettings, forceReapply: Boolean = false) {
        syncDsp(settings, forceReapply = forceReapply)
    }

    private fun ensureInitialized() {
        if (initialized) return
        initialized = true
        equalizer = runCatching { Equalizer(0, 0) }.getOrNull()
        bassBoost = runCatching { BassBoost(0, 0) }.getOrNull()
        loudnessEnhancer = runCatching { LoudnessEnhancer(0) }.getOrNull()
    }

    private fun syncDsp(settings: AudioEqSettings, forceReapply: Boolean) {
        val shouldRunDsp = settings.enabled && (isAppForeground || isBackgroundPlaybackActive)
        if (!shouldRunDsp) {
            if (initialized) {
                releaseInternal()
            }
            lastApplied = settings
            return
        }

        if (!forceReapply && initialized && lastApplied == settings) {
            return
        }

        ensureInitialized()

        runCatching {
            equalizer?.let { eq ->
                val numBands = runCatching { eq.numberOfBands.toInt() }.getOrDefault(0)
                if (numBands > 0 && settings.bandLevelsMb.isNotEmpty()) {
                    eq.enabled = true
                    val range = runCatching { eq.bandLevelRange }.getOrNull()
                    val minMb = range?.getOrNull(0)?.toInt() ?: -1200
                    val maxMb = range?.getOrNull(1)?.toInt()?.coerceAtLeast(minMb) ?: 1200

                    for (bandIdx in 0 until numBands) {
                        val mappedIdx = ((bandIdx.toFloat() / numBands) *
                            settings.bandLevelsMb.size).toInt()
                            .coerceIn(0, settings.bandLevelsMb.lastIndex)
                        val targetLevel = settings.bandLevelsMb[mappedIdx]
                            .coerceIn(minMb, maxMb)
                            .toShort()
                        runCatching { eq.setBandLevel(bandIdx.toShort(), targetLevel) }
                    }
                }
            }
        }

        runCatching {
            bassBoost?.let { bb ->
                val enableBass = settings.bassBoostStrength > 0
                bb.enabled = enableBass
                if (enableBass && bb.strengthSupported) {
                    bb.setStrength(settings.bassBoostStrength.coerceIn(0, 1000).toShort())
                }
            }
        }

        runCatching {
            loudnessEnhancer?.let { le ->
                val enableLoudness = settings.loudnessGainMb > 0
                le.enabled = enableLoudness
                if (enableLoudness) {
                    le.setTargetGain(settings.loudnessGainMb.coerceIn(0, 1000))
                }
            }
        }

        lastApplied = settings
    }

    @Synchronized
    fun release() {
        releaseInternal()
    }

    private fun releaseInternal() {
        runCatching { equalizer?.enabled = false }
        runCatching { bassBoost?.enabled = false }
        runCatching { loudnessEnhancer?.enabled = false }
        runCatching { equalizer?.release() }
        runCatching { bassBoost?.release() }
        runCatching { loudnessEnhancer?.release() }
        equalizer = null
        bassBoost = null
        loudnessEnhancer = null
        initialized = false
    }
}
