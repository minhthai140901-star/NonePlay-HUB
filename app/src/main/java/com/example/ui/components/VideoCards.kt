package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import android.graphics.Bitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import com.example.R
import com.example.data.model.VideoItem
import com.example.ui.theme.CobaltBevelBright
import com.example.ui.theme.CobaltBevelMid
import com.example.ui.theme.FrostedSkyLight
import com.example.util.DevicePerformanceProfile
import androidx.compose.foundation.border

private val CardThumbBottomScrim = Brush.verticalGradient(
    colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.65f))
)

private val CardChannelAvatarBrush = Brush.linearGradient(
    listOf(
        CobaltBevelBright.copy(alpha = 0.30f),
        CobaltBevelMid.copy(alpha = 0.16f)
    )
)

private fun isLetterboxedYouTubeThumb(url: String): Boolean {
    return url.contains("hqdefault.jpg", ignoreCase = true) ||
        url.contains("sddefault.jpg", ignoreCase = true)
}

/**
 * Displays the real YouTube channel logo via Coil AsyncImage (circular avatar matching modern video feeds)
 * and gracefully falls back to a frosted glass monogram ONLY when the avatar URL is blank or fails to load.
 */
@Composable
fun ChannelAvatar(
    channelName: String,
    avatarUrl: String,
    size: Dp = 38.dp,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    var loadFailed by remember(avatarUrl) { mutableStateOf(false) }
    val showRemoteImage = avatarUrl.startsWith("https://", ignoreCase = true) && !loadFailed

    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(CardChannelAvatarBrush)
            .border(
                1.dp,
                FrostedSkyLight.copy(alpha = 0.42f),
                CircleShape
            ),
        contentAlignment = Alignment.Center
    ) {
        if (showRemoteImage) {
            val request = remember(avatarUrl, context) {
                ImageRequest.Builder(context)
                    .data(avatarUrl)
                    .crossfade(true)
                    .build()
            }
            AsyncImage(
                model = request,
                contentDescription = stringResource(R.string.cd_channel_avatar),
                contentScale = ContentScale.Crop,
                onError = { loadFailed = true },
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Text(
                text = channelName.trim().take(1).uppercase().ifEmpty { "N" },
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.primary
            )
        }
    }
}

/**
 * YouTube-familiar edge-to-edge full-bleed video feed item with NonePlay's original
 * Obsidian/Cobalt-Sapphire visual identity (no YouTube trademarks or branding).
 */
@Composable
fun CinemaVideoCard(
    video: VideoItem,
    isSaved: Boolean,
    onClick: () -> Unit,
    onToggleSave: () -> Unit,
    roundedCorners: Boolean = false,
    modifier: Modifier = Modifier
) {
    val thumbShape = if (roundedCorners) RoundedCornerShape(14.dp) else RoundedCornerShape(0.dp)
    val context = LocalContext.current
    val deviceProfile = remember { DevicePerformanceProfile.current() }
    val needsLetterboxCrop = remember(video.thumbnailUrl) {
        isLetterboxedYouTubeThumb(video.thumbnailUrl)
    }
    val thumbRequest = remember(
        video.thumbnailUrl,
        context,
        deviceProfile.thumbnailWidthPx,
        deviceProfile.preferredBitmapConfig
    ) {
        ImageRequest.Builder(context)
            .data(video.thumbnailUrl)
            .size(deviceProfile.thumbnailWidthPx, deviceProfile.thumbnailHeightPx)
            .bitmapConfig(deviceProfile.preferredBitmapConfig)
            .build()
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .testTag("video_card_${video.id}")
    ) {
        // Full-bleed 16:9 Thumbnail
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(16f / 9f)
                .clip(thumbShape)
                .background(Color(0xFF0A0B10))
        ) {
            AsyncImage(
                model = thumbRequest,
                contentDescription = video.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .then(
                        if (needsLetterboxCrop) {
                            Modifier.graphicsLayer {
                                scaleX = 1.35f
                                scaleY = 1.35f
                            }
                        } else {
                            Modifier
                        }
                    )
            )

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .align(Alignment.BottomCenter)
                    .background(CardThumbBottomScrim)
            )

            // Bottom-right duration timestamp pill
            if (video.duration.isNotBlank()) {
                Surface(
                    color = Color.Black.copy(alpha = 0.84f),
                    shape = RoundedCornerShape(5.dp),
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(8.dp)
                ) {
                    Text(
                        text = video.duration,
                        style = MaterialTheme.typography.labelMedium,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }
        }

        // Clean YouTube-ergonomic Metadata Row
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(
                    start = if (roundedCorners) 2.dp else 12.dp,
                    end = 4.dp,
                    top = 10.dp,
                    bottom = 14.dp
                ),
            verticalAlignment = Alignment.Top
        ) {
            ChannelAvatar(
                channelName = video.channelName,
                avatarUrl = video.channelAvatarUrl,
                size = 38.dp
            )

            Spacer(modifier = Modifier.width(12.dp))

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = video.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(modifier = Modifier.height(3.dp))
                val metaText = remember(video.channelName, video.viewsText, video.publishedText) {
                    listOf(video.channelName, video.viewsText, video.publishedText)
                        .filter { it.isNotBlank() }
                        .joinToString(" • ")
                }
                Text(
                    text = metaText,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            GlassIconButton(
                icon = if (isSaved) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                contentDescription = stringResource(if (isSaved) R.string.action_saved else R.string.action_save),
                onClick = onToggleSave,
                selected = isSaved,
                tileSize = 34.dp,
                iconSize = 18.dp,
                modifier = Modifier.testTag("save_video_${video.id}")
            )
        }
    }
}

@Composable
fun HorizontalShelfVideoCard(
    video: VideoItem,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val needsLetterboxCrop = remember(video.thumbnailUrl) {
        isLetterboxedYouTubeThumb(video.thumbnailUrl)
    }
    val deviceProfile = remember { DevicePerformanceProfile.current() }
    val thumbRequest = remember(video.thumbnailUrl, context, deviceProfile.preferredBitmapConfig) {
        val w = if (deviceProfile.isHighResDisplay) 480 else 360
        val h = if (deviceProfile.isHighResDisplay) 270 else 202
        ImageRequest.Builder(context)
            .data(video.thumbnailUrl)
            .size(w, h)
            .bitmapConfig(deviceProfile.preferredBitmapConfig)
            .build()
    }
    Column(
        modifier = modifier
            .width(156.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .testTag("shelf_video_${video.id}")
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(16f / 9f)
                .clip(RoundedCornerShape(10.dp))
                .background(Color.Black)
        ) {
            AsyncImage(
                model = thumbRequest,
                contentDescription = video.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .then(
                        if (needsLetterboxCrop) {
                            Modifier.graphicsLayer {
                                scaleX = 1.35f
                                scaleY = 1.35f
                            }
                        } else {
                            Modifier
                        }
                    )
            )
            if (video.duration.isNotBlank()) {
                Surface(
                    color = Color.Black.copy(alpha = 0.82f),
                    shape = RoundedCornerShape(4.dp),
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(5.dp)
                ) {
                    Text(
                        text = video.duration,
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                    )
                }
            }
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = video.title,
            style = MaterialTheme.typography.titleSmall,
            color = MaterialTheme.colorScheme.onBackground,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = video.channelName,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun CompactVideoRow(
    video: VideoItem,
    onClick: () -> Unit,
    onRemove: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .testTag("compact_video_${video.id}"),
        color = MaterialTheme.colorScheme.surfaceContainer,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.3f))
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val context = LocalContext.current
            val needsLetterboxCrop = remember(video.thumbnailUrl) {
                isLetterboxedYouTubeThumb(video.thumbnailUrl)
            }
            val deviceProfile = remember { DevicePerformanceProfile.current() }
            val thumbRequest = remember(video.thumbnailUrl, context, deviceProfile.preferredBitmapConfig) {
                val w = if (deviceProfile.isHighResDisplay) 420 else 320
                val h = if (deviceProfile.isHighResDisplay) 236 else 180
                ImageRequest.Builder(context)
                    .data(video.thumbnailUrl)
                    .size(w, h)
                    .bitmapConfig(deviceProfile.preferredBitmapConfig)
                    .build()
            }
            Box(
                modifier = Modifier
                    .width(136.dp)
                    .aspectRatio(16f / 9f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color.Black)
            ) {
                AsyncImage(
                    model = thumbRequest,
                    contentDescription = video.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .fillMaxSize()
                        .then(
                            if (needsLetterboxCrop) {
                                Modifier.graphicsLayer {
                                    scaleX = 1.35f
                                    scaleY = 1.35f
                                }
                            } else {
                                Modifier
                            }
                        )
                )
                if (video.duration.isNotBlank()) {
                    Surface(
                        color = Color.Black.copy(alpha = 0.82f),
                        shape = RoundedCornerShape(4.dp),
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .padding(4.dp)
                    ) {
                        Text(
                            text = video.duration,
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.width(12.dp))

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = video.title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(modifier = Modifier.height(3.dp))
                Text(
                    text = video.channelName,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                val sub = remember(video.viewsText, video.publishedText) {
                    listOf(video.viewsText, video.publishedText)
                        .filter { it.isNotBlank() }
                        .joinToString(" • ")
                }
                if (sub.isNotBlank()) {
                    Text(
                        text = sub,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.8f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            if (onRemove != null) {
                IconButton(
                    onClick = onRemove,
                    modifier = Modifier.testTag("remove_video_${video.id}")
                ) {
                    Icon(
                        imageVector = Icons.Filled.DeleteOutline,
                        contentDescription = stringResource(R.string.action_clear),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
fun PasteLinkDialog(
    errorMessage: String?,
    onClearError: () -> Unit = {},
    onDismiss: () -> Unit,
    onSubmit: (String) -> Unit
) {
    var linkText by remember { mutableStateOf("") }
    val clipboard = LocalClipboardManager.current

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            GlassIconTile(
                icon = Icons.Filled.Link,
                contentDescription = null,
                selected = true,
                tileSize = 46.dp,
                iconSize = 24.dp,
                cornerRadius = 15.dp
            )
        },
        title = {
            Text(
                text = stringResource(R.string.dialog_paste_title),
                style = MaterialTheme.typography.titleLarge
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = linkText,
                    onValueChange = {
                        linkText = it
                        if (errorMessage != null) onClearError()
                    },
                    placeholder = {
                        Text(
                            text = stringResource(R.string.dialog_paste_hint),
                            style = MaterialTheme.typography.bodyMedium
                        )
                    },
                    singleLine = true,
                    isError = errorMessage != null,
                    shape = RoundedCornerShape(14.dp),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(
                        onGo = { onSubmit(linkText.trim()) }
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("paste_link_input")
                )
                if (errorMessage != null) {
                    Text(
                        text = errorMessage,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                }
                OutlinedButton(
                    onClick = {
                        val pasted = clipboard.getText()?.text?.trim().orEmpty()
                        if (pasted.isNotBlank()) {
                            linkText = pasted
                            if (errorMessage != null) onClearError()
                        }
                    },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("paste_from_clipboard_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.ContentPaste,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(stringResource(R.string.dialog_paste_clipboard))
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(linkText) },
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.testTag("paste_link_play_button")
            ) {
                Icon(
                    imageVector = Icons.Filled.PlayArrow,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text(stringResource(R.string.action_play))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.action_close))
            }
        }
    )
}
