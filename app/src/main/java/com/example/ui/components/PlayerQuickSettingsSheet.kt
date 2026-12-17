package com.example.ui.components

import android.app.Activity
import android.content.Context
import android.media.AudioManager
import android.view.WindowManager
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.BrightnessAuto
import androidx.compose.material.icons.filled.BrightnessHigh
import androidx.compose.material.icons.filled.BrightnessLow
import androidx.compose.material.icons.filled.Eco
import androidx.compose.material.icons.filled.Equalizer
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.TouchApp
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import kotlin.math.roundToInt

/**
 * In-player Quick Settings sheet for instant Screen Brightness (per-Window, zero permissions)
 * and Media Volume (AudioManager STREAM_MUSIC), plus quick shortcuts to EQ, Sleep Timer, and Eco Mode.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlayerQuickSettingsSheet(
    activity: Activity?,
    eqEnabled: Boolean,
    sleepTimerActive: Boolean,
    ecoModeEnabled: Boolean,
    onOpenEq: () -> Unit,
    onOpenSleepTimer: () -> Unit,
    onToggleEcoMode: (Boolean) -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    // Read current per-window brightness (-1f means system auto)
    val initialWindowBrightness = remember(activity) {
        activity?.window?.attributes?.screenBrightness
            ?: WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
    }
    var isAutoBrightness by remember { mutableStateOf(initialWindowBrightness < 0f) }
    var brightnessValue by remember {
        mutableFloatStateOf(
            if (initialWindowBrightness < 0f) 0.55f
            else initialWindowBrightness.coerceIn(0.05f, 1.0f)
        )
    }

    // Read current STREAM_MUSIC volume
    val audioManager = remember(activity) {
        activity?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    }
    val maxVolume = remember(audioManager) {
        (audioManager?.getStreamMaxVolume(AudioManager.STREAM_MUSIC) ?: 15).coerceAtLeast(1)
    }
    var currentVolume by remember(audioManager) {
        mutableIntStateOf(
            audioManager?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: (maxVolume / 2)
        )
    }
    var lastNonZeroVolume by remember {
        mutableIntStateOf(currentVolume.coerceAtLeast((maxVolume * 0.4f).roundToInt().coerceAtLeast(1)))
    }

    fun applyWindowBrightness(value: Float) {
        val act = activity ?: return
        runCatching {
            val lp = act.window.attributes
            lp.screenBrightness = value
            act.window.attributes = lp
        }
    }

    fun applyMediaVolume(target: Int) {
        val clamped = target.coerceIn(0, maxVolume)
        currentVolume = clamped
        if (clamped > 0) lastNonZeroVolume = clamped
        runCatching {
            audioManager?.setStreamVolume(AudioManager.STREAM_MUSIC, clamped, 0)
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        modifier = Modifier.testTag("player_quick_settings_sheet")
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .navigationBarsPadding()
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = stringResource(R.string.quick_settings_title),
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface
            )

            // 1. Brightness Control Card
            GlassSurfaceCard(
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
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
                                icon = if (isAutoBrightness) Icons.Filled.BrightnessAuto
                                else if (brightnessValue < 0.45f) Icons.Filled.BrightnessLow
                                else Icons.Filled.BrightnessHigh,
                                contentDescription = null,
                                selected = !isAutoBrightness,
                                accentColor = MaterialTheme.colorScheme.tertiary,
                                tileSize = 30.dp,
                                iconSize = 16.dp,
                                cornerRadius = 9.dp
                            )
                            Text(
                                text = stringResource(R.string.quick_brightness_label),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = if (isAutoBrightness) {
                                    stringResource(R.string.quick_brightness_auto)
                                } else {
                                    "${(brightnessValue * 100f).roundToInt()}%"
                                },
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.tertiary
                            )
                            Surface(
                                color = if (isAutoBrightness) MaterialTheme.colorScheme.tertiaryContainer
                                else MaterialTheme.colorScheme.surfaceContainerHigh,
                                shape = RoundedCornerShape(50),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .clickable {
                                        isAutoBrightness = !isAutoBrightness
                                        if (isAutoBrightness) {
                                            applyWindowBrightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE)
                                        } else {
                                            applyWindowBrightness(brightnessValue)
                                        }
                                    }
                                    .testTag("quick_brightness_auto_chip")
                            ) {
                                Text(
                                    text = stringResource(R.string.quick_brightness_auto),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isAutoBrightness) MaterialTheme.colorScheme.onTertiaryContainer
                                    else MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(
                            onClick = {
                                isAutoBrightness = false
                                val next = (brightnessValue - 0.15f).coerceIn(0.05f, 1.0f)
                                brightnessValue = next
                                applyWindowBrightness(next)
                            },
                            modifier = Modifier.testTag("quick_brightness_minus")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Remove,
                                contentDescription = stringResource(R.string.quick_brightness_down),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        Slider(
                            value = brightnessValue,
                            onValueChange = { value ->
                                isAutoBrightness = false
                                brightnessValue = value.coerceIn(0.05f, 1.0f)
                                applyWindowBrightness(brightnessValue)
                            },
                            valueRange = 0.05f..1.0f,
                            colors = SliderDefaults.colors(
                                thumbColor = MaterialTheme.colorScheme.tertiary,
                                activeTrackColor = MaterialTheme.colorScheme.tertiary
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("quick_brightness_slider")
                        )

                        IconButton(
                            onClick = {
                                isAutoBrightness = false
                                val next = (brightnessValue + 0.15f).coerceIn(0.05f, 1.0f)
                                brightnessValue = next
                                applyWindowBrightness(next)
                            },
                            modifier = Modifier.testTag("quick_brightness_plus")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Add,
                                contentDescription = stringResource(R.string.quick_brightness_up),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // 2. Volume Control Card
            GlassSurfaceCard(
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val volPercent = ((currentVolume.toFloat() / maxVolume) * 100f).roundToInt()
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
                                icon = if (currentVolume == 0) Icons.AutoMirrored.Filled.VolumeOff
                                else Icons.AutoMirrored.Filled.VolumeUp,
                                contentDescription = null,
                                selected = currentVolume > 0,
                                accentColor = MaterialTheme.colorScheme.primary,
                                tileSize = 30.dp,
                                iconSize = 16.dp,
                                cornerRadius = 9.dp
                            )
                            Text(
                                text = stringResource(R.string.quick_volume_label),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "$volPercent%",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Surface(
                                color = if (currentVolume == 0) MaterialTheme.colorScheme.primaryContainer
                                else MaterialTheme.colorScheme.surfaceContainerHigh,
                                shape = RoundedCornerShape(50),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .clickable {
                                        if (currentVolume == 0) applyMediaVolume(lastNonZeroVolume)
                                        else applyMediaVolume(0)
                                    }
                                    .testTag("quick_volume_mute_chip")
                            ) {
                                Text(
                                    text = stringResource(
                                        if (currentVolume == 0) R.string.quick_volume_unmute
                                        else R.string.quick_volume_mute
                                    ),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (currentVolume == 0) MaterialTheme.colorScheme.onPrimaryContainer
                                    else MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(
                            onClick = { applyMediaVolume(currentVolume - 1) },
                            modifier = Modifier.testTag("quick_volume_minus")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Remove,
                                contentDescription = stringResource(R.string.quick_volume_down),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        Slider(
                            value = currentVolume.toFloat(),
                            onValueChange = { applyMediaVolume(it.roundToInt()) },
                            valueRange = 0f..maxVolume.toFloat(),
                            colors = SliderDefaults.colors(
                                thumbColor = MaterialTheme.colorScheme.primary,
                                activeTrackColor = MaterialTheme.colorScheme.primary
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("quick_volume_slider")
                        )

                        IconButton(
                            onClick = { applyMediaVolume(currentVolume + 1) },
                            modifier = Modifier.testTag("quick_volume_plus")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Add,
                                contentDescription = stringResource(R.string.quick_volume_up),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // 3. Quick Shortcuts Row (EQ, Sleep Timer, Eco Mode)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                QuickShortcutTile(
                    icon = Icons.Filled.Equalizer,
                    label = stringResource(R.string.eq_short_label),
                    active = eqEnabled,
                    onClick = {
                        onDismiss()
                        onOpenEq()
                    },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("quick_shortcut_eq")
                )
                QuickShortcutTile(
                    icon = Icons.Filled.Bedtime,
                    label = stringResource(R.string.player_sleep_timer),
                    active = sleepTimerActive,
                    onClick = {
                        onDismiss()
                        onOpenSleepTimer()
                    },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("quick_shortcut_timer")
                )
                QuickShortcutTile(
                    icon = Icons.Filled.Eco,
                    label = stringResource(R.string.eco_short_label),
                    active = ecoModeEnabled,
                    onClick = { onToggleEcoMode(!ecoModeEnabled) },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("quick_shortcut_eco")
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))

            // 4. Gesture Guide Pill
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.TouchApp,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = stringResource(R.string.gesture_hint_summary),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Spacer(modifier = Modifier.height(2.dp))
        }
    }
}

@Composable
private fun QuickShortcutTile(
    icon: ImageVector,
    label: String,
    active: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    GlassSurfaceCard(
        shape = RoundedCornerShape(16.dp),
        highlighted = active,
        accentColor = MaterialTheme.colorScheme.secondary,
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 12.dp, horizontal = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            GlassIconTile(
                icon = icon,
                contentDescription = null,
                selected = active,
                accentColor = MaterialTheme.colorScheme.secondary,
                tileSize = 34.dp,
                iconSize = 18.dp,
                cornerRadius = 11.dp
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = if (active) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurface,
                maxLines = 1
            )
        }
    }
}
