package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Equalizer
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.prefs.AudioEqSettings
import com.example.data.prefs.EqPreset
import kotlin.math.roundToInt

private val bandLabelResIds = listOf(
    R.string.eq_band_deep_bass,
    R.string.eq_band_bass,
    R.string.eq_band_vocal,
    R.string.eq_band_clarity,
    R.string.eq_band_treble
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AudioEqualizerSheet(
    eqSettings: AudioEqSettings,
    onSetEnabled: (Boolean) -> Unit,
    onSelectPreset: (EqPreset) -> Unit,
    onBandChange: (Int, Int) -> Unit,
    onBassBoostChange: (Int) -> Unit,
    onLoudnessChange: (Int) -> Unit,
    onReset: () -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 6.dp)
                .testTag("audio_eq_sheet")
        ) {
            // Header + Master Toggle
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    GlassIconTile(
                        icon = Icons.Filled.Equalizer,
                        contentDescription = null,
                        selected = eqSettings.enabled,
                        accentColor = MaterialTheme.colorScheme.secondary,
                        tileSize = 40.dp,
                        iconSize = 22.dp,
                        cornerRadius = 13.dp
                    )
                    Column {
                        Text(
                            text = stringResource(R.string.eq_title),
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = stringResource(R.string.eq_subtitle),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Switch(
                    checked = eqSettings.enabled,
                    onCheckedChange = onSetEnabled,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = MaterialTheme.colorScheme.onSecondary,
                        checkedTrackColor = MaterialTheme.colorScheme.secondary
                    ),
                    modifier = Modifier.testTag("eq_master_switch")
                )
            }

            Spacer(modifier = Modifier.height(14.dp))

            // Preset Chips Row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val basePresets = listOf(
                    EqPreset.FLAT to R.string.eq_preset_flat,
                    EqPreset.BASS_BOOST to R.string.eq_preset_bass,
                    EqPreset.VOCAL to R.string.eq_preset_vocal,
                    EqPreset.POP to R.string.eq_preset_pop,
                    EqPreset.ROCK to R.string.eq_preset_rock,
                    EqPreset.CINEMA to R.string.eq_preset_cinema
                )
                val presets = if (eqSettings.preset == EqPreset.CUSTOM) {
                    listOf(EqPreset.CUSTOM to R.string.eq_preset_custom) + basePresets
                } else {
                    basePresets
                }
                presets.forEach { (preset, labelRes) ->
                    val selected = eqSettings.enabled && eqSettings.preset == preset
                    GlassPill(
                        label = stringResource(labelRes),
                        selected = selected,
                        onClick = {
                            if (preset == EqPreset.CUSTOM) {
                                onSetEnabled(true)
                            } else {
                                onSelectPreset(preset)
                            }
                        },
                        cornerRadius = 12.dp,
                        modifier = Modifier
                            .heightIn(min = 40.dp)
                            .testTag("eq_preset_${preset.name.lowercase()}")
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // 5-Band Frequency Sliders Card
            GlassSurfaceCard(
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
                    eqSettings.bandLevelsMb.forEachIndexed { index, levelMb ->
                        val stepValue = (levelMb / 100f).roundToInt()
                        val levelText = when {
                            stepValue > 0 -> "+$stepValue"
                            else -> "$stepValue"
                        }
                        val labelRes = bandLabelResIds.getOrElse(index) { R.string.eq_band_vocal }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = stringResource(labelRes),
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.width(74.dp)
                            )
                            Slider(
                                value = levelMb.toFloat(),
                                onValueChange = { onBandChange(index, it.roundToInt()) },
                                valueRange = -1200f..1200f,
                                colors = SliderDefaults.colors(
                                    thumbColor = if (eqSettings.enabled) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    activeTrackColor = if (eqSettings.enabled) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline
                                ),
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                text = levelText,
                                style = MaterialTheme.typography.labelMedium,
                                color = if (eqSettings.enabled) {
                                    MaterialTheme.colorScheme.secondary
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                                modifier = Modifier.width(34.dp)
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            // Bass Boost + Loudness Boost Card
            GlassSurfaceCard(
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(9.dp)
                        ) {
                            GlassIconTile(
                                icon = Icons.Filled.GraphicEq,
                                contentDescription = null,
                                selected = eqSettings.enabled && eqSettings.bassBoostStrength > 0,
                                accentColor = MaterialTheme.colorScheme.secondary,
                                tileSize = 28.dp,
                                iconSize = 15.dp,
                                cornerRadius = 9.dp
                            )
                            Text(
                                text = stringResource(R.string.eq_bass_boost),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        Text(
                            text = "${(eqSettings.bassBoostStrength / 10)}%",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.secondary
                        )
                    }
                    Slider(
                        value = eqSettings.bassBoostStrength.toFloat(),
                        onValueChange = { onBassBoostChange(it.roundToInt()) },
                        valueRange = 0f..1000f,
                        colors = SliderDefaults.colors(
                            thumbColor = if (eqSettings.enabled) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant,
                            activeTrackColor = if (eqSettings.enabled) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.outline
                        )
                    )

                    HorizontalDivider(
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f),
                        modifier = Modifier.padding(vertical = 4.dp)
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            GlassIconTile(
                                icon = Icons.AutoMirrored.Filled.VolumeUp,
                                contentDescription = null,
                                selected = eqSettings.enabled && eqSettings.loudnessGainMb > 0,
                                accentColor = MaterialTheme.colorScheme.tertiary,
                                tileSize = 28.dp,
                                iconSize = 15.dp,
                                cornerRadius = 9.dp
                            )
                            Text(
                                text = stringResource(R.string.eq_loudness_boost),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        Text(
                            text = "${(eqSettings.loudnessGainMb / 10)}%",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.tertiary
                        )
                    }
                    Slider(
                        value = eqSettings.loudnessGainMb.toFloat(),
                        onValueChange = { onLoudnessChange(it.roundToInt()) },
                        valueRange = 0f..1000f,
                        colors = SliderDefaults.colors(
                            thumbColor = if (eqSettings.enabled) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant,
                            activeTrackColor = if (eqSettings.enabled) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.outline
                        )
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = stringResource(R.string.eq_autosave_note),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.weight(1f)
                )
                TextButton(
                    onClick = onReset,
                    modifier = Modifier.testTag("eq_reset_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(stringResource(R.string.action_reset))
                }
            }

            Spacer(modifier = Modifier.height(8.dp))
        }
    }
}
