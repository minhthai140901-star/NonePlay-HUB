package com.example.data.prefs

import android.content.Context
import androidx.compose.runtime.Immutable
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine

private val Context.shieldDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "pureplay_shield_prefs"
)

enum class ThemeMode {
    DARK, LIGHT, SYSTEM
}

enum class AppLanguage(val code: String) {
    VI("vi"),
    EN("en")
}

enum class EqPreset(val bandsMb: List<Int>, val defaultBass: Int) {
    FLAT(listOf(0, 0, 0, 0, 0), 0),
    BASS_BOOST(listOf(750, 450, 50, 100, 200), 650),
    VOCAL(listOf(-200, 150, 550, 450, 100), 100),
    POP(listOf(250, 400, 150, 350, 450), 300),
    ROCK(listOf(550, 200, -150, 400, 600), 400),
    CINEMA(listOf(600, 250, 300, 250, 450), 500),
    CUSTOM(listOf(0, 0, 0, 0, 0), 0)
}

@Immutable
data class AudioEqSettings(
    val enabled: Boolean = false,
    val preset: EqPreset = EqPreset.FLAT,
    val bandLevelsMb: List<Int> = EqPreset.FLAT.bandsMb, // 5 bands: 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz (-1200..1200 mB)
    val bassBoostStrength: Int = 0, // 0..1000
    val loudnessGainMb: Int = 0     // 0..1000
)

@Immutable
data class ShieldSettings(
    val adBlockerEnabled: Boolean = true,
    val cosmeticFilterEnabled: Boolean = true,
    val hideShorts: Boolean = false,
    val focusMode: Boolean = false,
    val preferWebPlayer: Boolean = true,
    val backgroundPlayEnabled: Boolean = true,
    val autoplayNextEnabled: Boolean = true,
    val ecoModeEnabled: Boolean = false,
    val totalAdsBlocked: Long = 0L,
    val themeMode: ThemeMode = ThemeMode.DARK,
    val language: AppLanguage = AppLanguage.VI,
    val shortcutBubbleOpacityPercent: Int = 100,
    val audioEq: AudioEqSettings = AudioEqSettings()
)

class ShieldPreferencesRepository(private val context: Context) {

    private object Keys {
        val AD_BLOCKER = booleanPreferencesKey("ad_blocker_enabled")
        val COSMETIC_FILTER = booleanPreferencesKey("cosmetic_filter_enabled")
        val HIDE_SHORTS = booleanPreferencesKey("hide_shorts")
        val FOCUS_MODE = booleanPreferencesKey("focus_mode")
        val PREFER_WEB_PLAYER = booleanPreferencesKey("prefer_web_player")
        val BACKGROUND_PLAY = booleanPreferencesKey("background_play_enabled")
        val AUTOPLAY_NEXT = booleanPreferencesKey("autoplay_next_enabled")
        val ECO_MODE = booleanPreferencesKey("eco_mode_enabled")
        val TOTAL_ADS_BLOCKED = longPreferencesKey("total_ads_blocked")
        val THEME_MODE = stringPreferencesKey("theme_mode")
        val LANGUAGE = stringPreferencesKey("app_language")
        val SHORTCUT_BUBBLE_OPACITY = intPreferencesKey("shortcut_bubble_opacity_percent")
        val EQ_ENABLED = booleanPreferencesKey("eq_enabled")
        val EQ_PRESET = stringPreferencesKey("eq_preset")
        val EQ_BANDS = stringPreferencesKey("eq_bands")
        val EQ_BASS = intPreferencesKey("eq_bass_strength")
        val EQ_LOUDNESS = intPreferencesKey("eq_loudness_mb")
    }

    init {
        EqProfileStore.init(context)
    }

    val settingsFlow: Flow<ShieldSettings> = combine(
        context.shieldDataStore.data,
        EqProfileStore.eqFlow
    ) { prefs, liveEq ->
        val themeMode = runCatching {
            ThemeMode.valueOf(prefs[Keys.THEME_MODE] ?: ThemeMode.DARK.name)
        }.getOrDefault(ThemeMode.DARK)

        val language = runCatching {
            AppLanguage.valueOf(prefs[Keys.LANGUAGE] ?: AppLanguage.VI.name)
        }.getOrDefault(AppLanguage.VI)

        ShieldSettings(
            adBlockerEnabled = prefs[Keys.AD_BLOCKER] ?: true,
            cosmeticFilterEnabled = prefs[Keys.COSMETIC_FILTER] ?: true,
            hideShorts = prefs[Keys.HIDE_SHORTS] ?: false,
            focusMode = prefs[Keys.FOCUS_MODE] ?: false,
            preferWebPlayer = prefs[Keys.PREFER_WEB_PLAYER] ?: true,
            backgroundPlayEnabled = prefs[Keys.BACKGROUND_PLAY] ?: true,
            autoplayNextEnabled = prefs[Keys.AUTOPLAY_NEXT] ?: true,
            ecoModeEnabled = prefs[Keys.ECO_MODE] ?: false,
            totalAdsBlocked = prefs[Keys.TOTAL_ADS_BLOCKED] ?: 0L,
            themeMode = themeMode,
            language = language,
            shortcutBubbleOpacityPercent = (prefs[Keys.SHORTCUT_BUBBLE_OPACITY] ?: 100).coerceIn(0, 100),
            audioEq = liveEq
        )
    }

    suspend fun setAdBlockerEnabled(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.AD_BLOCKER] = enabled }
    }

    suspend fun setCosmeticFilterEnabled(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.COSMETIC_FILTER] = enabled }
    }

    suspend fun setHideShorts(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.HIDE_SHORTS] = enabled }
    }

    suspend fun setFocusMode(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.FOCUS_MODE] = enabled }
    }

    suspend fun setPreferWebPlayer(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.PREFER_WEB_PLAYER] = enabled }
    }

    suspend fun setBackgroundPlayEnabled(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.BACKGROUND_PLAY] = enabled }
    }

    suspend fun setAutoplayNextEnabled(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.AUTOPLAY_NEXT] = enabled }
    }

    suspend fun setEcoModeEnabled(enabled: Boolean) {
        context.shieldDataStore.edit { it[Keys.ECO_MODE] = enabled }
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.shieldDataStore.edit { it[Keys.THEME_MODE] = mode.name }
    }

    suspend fun setLanguage(language: AppLanguage) {
        context.shieldDataStore.edit { it[Keys.LANGUAGE] = language.name }
    }

    suspend fun setShortcutBubbleOpacityPercent(percent: Int) {
        context.shieldDataStore.edit {
            it[Keys.SHORTCUT_BUBBLE_OPACITY] = percent.coerceIn(0, 100)
        }
    }

    suspend fun updateAudioEq(eq: AudioEqSettings) {
        EqProfileStore.save(context, eq)
        context.shieldDataStore.edit { prefs ->
            prefs[Keys.EQ_ENABLED] = eq.enabled
            prefs[Keys.EQ_PRESET] = eq.preset.name
            prefs[Keys.EQ_BANDS] = eq.bandLevelsMb.joinToString(",")
            prefs[Keys.EQ_BASS] = eq.bassBoostStrength.coerceIn(0, 1000)
            prefs[Keys.EQ_LOUDNESS] = eq.loudnessGainMb.coerceIn(0, 1000)
        }
    }

    suspend fun incrementAdsBlocked(delta: Long = 1L) {
        if (delta <= 0L) return
        context.shieldDataStore.edit { prefs ->
            val current = prefs[Keys.TOTAL_ADS_BLOCKED] ?: 0L
            prefs[Keys.TOTAL_ADS_BLOCKED] = current + delta
        }
    }
}
