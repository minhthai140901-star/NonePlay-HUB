package com.example.data.prefs

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Synchronous, crash-safe EQ profile store backed by SharedPreferences.
 * Guarantees that:
 * 1. EQ settings load immediately at app cold-start with zero flicker to default FLAT/OFF.
 * 2. Rapid slider drags mutate an atomic in-memory StateFlow and flush via QueuedWork on stop,
 *    so users never lose changes or have to reconfigure EQ on relaunch.
 * 3. Stored in shared_prefs (never cleared by Clear Cache).
 */
object EqProfileStore {

    private const val PREFS_NAME = "noneplay_eq_profile"
    private const val KEY_ENABLED = "eq_enabled"
    private const val KEY_PRESET = "eq_preset"
    private const val KEY_BANDS = "eq_bands"
    private const val KEY_BASS = "eq_bass_strength"
    private const val KEY_LOUDNESS = "eq_loudness_mb"

    private val _eqFlow = MutableStateFlow(AudioEqSettings())
    val eqFlow: StateFlow<AudioEqSettings> = _eqFlow.asStateFlow()

    @Volatile
    private var initialized = false

    fun init(context: Context): AudioEqSettings {
        if (initialized) return _eqFlow.value
        synchronized(this) {
            if (initialized) return _eqFlow.value
            val loaded = readFromPrefs(context.applicationContext)
            _eqFlow.value = loaded
            initialized = true
            return loaded
        }
    }

    fun current(context: Context): AudioEqSettings {
        if (!initialized) init(context)
        return _eqFlow.value
    }

    private fun sanitize(eq: AudioEqSettings): AudioEqSettings {
        val safeBands = if (eq.bandLevelsMb.size == 5) {
            eq.bandLevelsMb.map { it.coerceIn(-1200, 1200) }
        } else {
            eq.preset.bandsMb
        }
        return eq.copy(
            bandLevelsMb = safeBands,
            bassBoostStrength = eq.bassBoostStrength.coerceIn(0, 1000),
            loudnessGainMb = eq.loudnessGainMb.coerceIn(0, 1000)
        )
    }

    fun update(context: Context, transform: (AudioEqSettings) -> AudioEqSettings): AudioEqSettings {
        if (!initialized) init(context)
        val updated = synchronized(this) {
            val next = sanitize(transform(_eqFlow.value))
            _eqFlow.value = next
            writeToPrefs(context.applicationContext, next)
            next
        }
        return updated
    }

    fun save(context: Context, settings: AudioEqSettings): AudioEqSettings {
        return update(context) { settings }
    }

    private fun readFromPrefs(appContext: Context): AudioEqSettings {
        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val enabled = prefs.getBoolean(KEY_ENABLED, false)
        val preset = runCatching {
            EqPreset.valueOf(prefs.getString(KEY_PRESET, EqPreset.FLAT.name) ?: EqPreset.FLAT.name)
        }.getOrDefault(EqPreset.FLAT)

        val bands = prefs.getString(KEY_BANDS, null)
            ?.split(",")
            ?.mapNotNull { it.trim().toIntOrNull()?.coerceIn(-1200, 1200) }
            ?.takeIf { it.size == 5 }
            ?: preset.bandsMb

        val bass = prefs.getInt(KEY_BASS, preset.defaultBass).coerceIn(0, 1000)
        val loudness = prefs.getInt(KEY_LOUDNESS, 0).coerceIn(0, 1000)

        return AudioEqSettings(
            enabled = enabled,
            preset = preset,
            bandLevelsMb = bands,
            bassBoostStrength = bass,
            loudnessGainMb = loudness
        )
    }

    private fun writeToPrefs(appContext: Context, eq: AudioEqSettings) {
        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putBoolean(KEY_ENABLED, eq.enabled)
            .putString(KEY_PRESET, eq.preset.name)
            .putString(KEY_BANDS, eq.bandLevelsMb.joinToString(","))
            .putInt(KEY_BASS, eq.bassBoostStrength.coerceIn(0, 1000))
            .putInt(KEY_LOUDNESS, eq.loudnessGainMb.coerceIn(0, 1000))
            .apply()
    }
}
