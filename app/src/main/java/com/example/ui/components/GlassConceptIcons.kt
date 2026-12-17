package com.example.ui.components

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.ui.theme.CobaltBevelBright
import com.example.ui.theme.CobaltBevelDeep
import com.example.ui.theme.CobaltBevelMid
import com.example.ui.theme.FrostedSkyLight
import com.example.ui.theme.FrostedSkyMid
import com.example.ui.theme.IceFrostWhite

/**
 * Helper to detect whether the active MaterialTheme colorScheme is dark.
 */
@Composable
fun isGlassDarkTheme(): Boolean = MaterialTheme.colorScheme.background.luminance() < 0.4f

/**
 * Exact 3D Isometric Frosted Sapphire Glass brand mark faithfully reproducing
 * the NonePlay concept icon (deep royal cobalt 3D side bevel + frosted translucent
 * glacial sky-blue glass front plate + specular white rim + vivid cobalt play prism).
 */
@Composable
fun NonePlayGlassLogo(
    modifier: Modifier = Modifier,
    size: Dp = 36.dp,
    contentDescriptionText: String? = null
) {
    val isDark = isGlassDarkTheme()
    val containerShape = RoundedCornerShape((size.value * 0.28f).dp)

    Box(
        modifier = modifier
            .size(size)
            .clip(containerShape)
            .background(
                Brush.linearGradient(
                    colors = if (isDark) {
                        listOf(Color(0xFF15294D), Color(0xFF0C1830))
                    } else {
                        listOf(Color(0xFFFFFFFF), IceFrostWhite)
                    },
                    start = Offset.Zero,
                    end = Offset(Float.POSITIVE_INFINITY, Float.POSITIVE_INFINITY)
                )
            )
            .border(
                width = 1.dp,
                brush = Brush.linearGradient(
                    colors = if (isDark) {
                        listOf(Color(0x809AD4FF), Color(0x201E6FFF))
                    } else {
                        listOf(Color(0xFFFFFFFF), Color(0xFFBFD9FA))
                    }
                ),
                shape = containerShape
            )
            .then(
                if (contentDescriptionText != null) {
                    Modifier.semantics { contentDescription = contentDescriptionText }
                } else {
                    Modifier
                }
            ),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.size(size * 0.78f)) {
            val w = this.size.width
            val h = this.size.height

            // 1. Back 3D Deep Royal Cobalt Bevel (isometric shifted top-left)
            val bevelPath = Path().apply {
                moveTo(w * 0.14f, h * 0.34f)
                quadraticTo(w * 0.14f, h * 0.23f, w * 0.24f, h * 0.18f)
                lineTo(w * 0.59f, h * 0.05f)
                quadraticTo(w * 0.69f, h * 0.01f, w * 0.76f, h * 0.09f)
                lineTo(w * 0.84f, h * 0.16f)
                lineTo(w * 0.35f, h * 0.87f)
                lineTo(w * 0.23f, h * 0.84f)
                quadraticTo(w * 0.14f, h * 0.79f, w * 0.14f, h * 0.68f)
                close()
            }
            drawPath(
                path = bevelPath,
                brush = Brush.linearGradient(
                    colors = listOf(CobaltBevelBright, CobaltBevelMid, CobaltBevelDeep),
                    start = Offset(w * 0.6f, 0f),
                    end = Offset(w * 0.14f, h * 0.85f)
                )
            )

            // 2. Front Translucent Frosted Glacial Sky-Blue Glass Plate (isometric plane)
            val frontPlate = Path().apply {
                moveTo(w * 0.29f, h * 0.37f)
                quadraticTo(w * 0.29f, h * 0.27f, w * 0.38f, h * 0.23f)
                lineTo(w * 0.74f, h * 0.10f)
                quadraticTo(w * 0.86f, h * 0.06f, w * 0.86f, h * 0.20f)
                lineTo(w * 0.86f, h * 0.63f)
                quadraticTo(w * 0.86f, h * 0.74f, w * 0.76f, h * 0.79f)
                lineTo(w * 0.40f, h * 0.92f)
                quadraticTo(w * 0.29f, h * 0.96f, w * 0.29f, h * 0.82f)
                close()
            }
            drawPath(
                path = frontPlate,
                brush = Brush.linearGradient(
                    colors = listOf(
                        FrostedSkyLight.copy(alpha = 0.94f),
                        FrostedSkyMid.copy(alpha = 0.88f),
                        Color(0xFF5FA8FA).copy(alpha = 0.85f)
                    ),
                    start = Offset(w * 0.32f, h * 0.12f),
                    end = Offset(w * 0.86f, h * 0.88f)
                )
            )
            // Specular White Glass Rim around the front frosted plate
            drawPath(
                path = frontPlate,
                brush = Brush.linearGradient(
                    colors = listOf(
                        Color.White.copy(alpha = 0.92f),
                        Color.White.copy(alpha = 0.38f),
                        Color(0xFFAAD6FF).copy(alpha = 0.75f)
                    ),
                    start = Offset(w * 0.28f, h * 0.14f),
                    end = Offset(w * 0.86f, h * 0.88f)
                ),
                style = Stroke(width = w * 0.055f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )

            // 3. Vivid Royal Cobalt Play Triangle framed with Frosted Ice-White Edge
            val playPath = Path().apply {
                moveTo(w * 0.48f, h * 0.38f)
                lineTo(w * 0.73f, h * 0.46f)
                lineTo(w * 0.48f, h * 0.71f)
                close()
            }
            drawPath(
                path = playPath,
                color = Color.White.copy(alpha = 0.88f),
                style = Stroke(width = w * 0.095f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )
            drawPath(
                path = playPath,
                brush = Brush.linearGradient(
                    colors = listOf(CobaltBevelBright, CobaltBevelMid, CobaltBevelDeep),
                    start = Offset(w * 0.72f, h * 0.44f),
                    end = Offset(w * 0.46f, h * 0.70f)
                )
            )
        }
    }
}

/**
 * Unified 3D Frosted Sapphire Glass Squircle Icon Tile.
 * Transforms every icon in the app into the exact 3D beveled cobalt + frosted glass aesthetic
 * of the concept icon:
 * - Deep royal-cobalt 3D offset bevel layer behind the tile
 * - Translucent frosted glass front squircle face with directional gradient
 * - Specular ice-white top-left rim highlight
 */
@Composable
fun GlassIconTile(
    icon: ImageVector,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    enabled: Boolean = true,
    accentColor: Color = MaterialTheme.colorScheme.primary,
    tileSize: Dp = 36.dp,
    iconSize: Dp = 19.dp,
    cornerRadius: Dp = (tileSize.value * 0.30f).dp
) {
    val isDark = isGlassDarkTheme()
    val shape = RoundedCornerShape(cornerRadius)
    val contentAlpha = if (enabled) 1f else 0.38f

    val bevelGradient = if (selected) {
        Brush.linearGradient(
            colors = listOf(CobaltBevelBright, accentColor, CobaltBevelDeep)
        )
    } else if (isDark) {
        Brush.linearGradient(
            colors = listOf(
                accentColor.copy(alpha = 0.50f * contentAlpha),
                CobaltBevelDeep.copy(alpha = 0.65f * contentAlpha)
            )
        )
    } else {
        Brush.linearGradient(
            colors = listOf(
                accentColor.copy(alpha = 0.36f * contentAlpha),
                CobaltBevelMid.copy(alpha = 0.50f * contentAlpha)
            )
        )
    }

    val frontFaceBrush = if (selected) {
        Brush.linearGradient(
            colors = listOf(
                CobaltBevelBright,
                accentColor,
                CobaltBevelMid
            ),
            start = Offset.Zero,
            end = Offset(Float.POSITIVE_INFINITY, Float.POSITIVE_INFINITY)
        )
    } else if (isDark) {
        Brush.linearGradient(
            colors = listOf(
                Color(0xFF1F3866).copy(alpha = 0.88f * contentAlpha),
                Color(0xFF122342).copy(alpha = 0.92f * contentAlpha)
            ),
            start = Offset.Zero,
            end = Offset(Float.POSITIVE_INFINITY, Float.POSITIVE_INFINITY)
        )
    } else {
        Brush.linearGradient(
            colors = listOf(
                Color(0xFFFFFFFF).copy(alpha = 0.96f * contentAlpha),
                Color(0xFFDCEBFF).copy(alpha = 0.92f * contentAlpha)
            ),
            start = Offset.Zero,
            end = Offset(Float.POSITIVE_INFINITY, Float.POSITIVE_INFINITY)
        )
    }

    val rimBrush = if (selected) {
        Brush.linearGradient(
            colors = listOf(
                Color.White.copy(alpha = 0.82f),
                FrostedSkyLight.copy(alpha = 0.45f),
                CobaltBevelBright.copy(alpha = 0.65f)
            )
        )
    } else if (isDark) {
        Brush.linearGradient(
            colors = listOf(
                FrostedSkyLight.copy(alpha = 0.42f * contentAlpha),
                accentColor.copy(alpha = 0.16f * contentAlpha)
            )
        )
    } else {
        Brush.linearGradient(
            colors = listOf(
                Color.White.copy(alpha = 0.95f * contentAlpha),
                accentColor.copy(alpha = 0.28f * contentAlpha)
            )
        )
    }

    val iconTint = when {
        selected -> Color.White
        isDark -> Color(0xFFD9ECFF).copy(alpha = contentAlpha)
        else -> accentColor.copy(alpha = contentAlpha)
    }

    Box(
        modifier = modifier.size(tileSize + 2.dp),
        contentAlignment = Alignment.Center
    ) {
        // 3D Isometric Cobalt Bevel Shadow Layer (bottom-left offset matching icon angle)
        Box(
            modifier = Modifier
                .size(tileSize)
                .offset(x = (-1.6).dp, y = 1.8.dp)
                .clip(shape)
                .background(bevelGradient)
        )

        // Front Frosted Glass Squircle Plate
        Box(
            modifier = Modifier
                .size(tileSize)
                .clip(shape)
                .background(frontFaceBrush)
                .border(width = 1.dp, brush = rimBrush, shape = shape),
            contentAlignment = Alignment.Center
        ) {
            // Subtle top specular frost sheen
            Canvas(modifier = Modifier.matchParentSize()) {
                drawRoundRect(
                    brush = Brush.verticalGradient(
                        colors = listOf(
                            Color.White.copy(alpha = if (selected) 0.28f else if (isDark) 0.13f else 0.55f),
                            Color.Transparent
                        ),
                        endY = size.height * 0.52f
                    ),
                    cornerRadius = CornerRadius(cornerRadius.toPx(), cornerRadius.toPx()),
                    size = Size(size.width, size.height * 0.52f)
                )
            }

            Icon(
                imageVector = icon,
                contentDescription = contentDescription,
                tint = iconTint,
                modifier = Modifier.size(iconSize)
            )
        }
    }
}

/**
 * Accessible 48dp touch-target button hosting a 3D Frosted Sapphire Glass icon tile.
 */
@Composable
fun GlassIconButton(
    icon: ImageVector,
    contentDescription: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    enabled: Boolean = true,
    accentColor: Color = MaterialTheme.colorScheme.primary,
    tileSize: Dp = 36.dp,
    iconSize: Dp = 19.dp
) {
    val interactionSource = remember { MutableInteractionSource() }
    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable(
                enabled = enabled,
                role = Role.Button,
                interactionSource = interactionSource,
                indication = ripple(bounded = true, radius = 24.dp),
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        GlassIconTile(
            icon = icon,
            contentDescription = contentDescription,
            selected = selected,
            enabled = enabled,
            accentColor = accentColor,
            tileSize = tileSize,
            iconSize = iconSize
        )
    }
}

/**
 * 3D Frosted Sapphire Glass navigation tab icon styled with balanced 1:1 smartphone
 * home-screen squircle proportions across all tabs in both the bottom dock and rail.
 */
@Composable
fun GlassNavTabIcon(
    icon: ImageVector,
    contentDescription: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    tileSize: Dp = 46.dp,
    iconSize: Dp = 24.dp,
    cornerRadius: Dp = 14.dp
) {
    val scale by animateFloatAsState(
        targetValue = if (selected) 1.04f else 1.0f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium
        ),
        label = "nav_tab_icon_scale"
    )
    GlassIconTile(
        icon = icon,
        contentDescription = contentDescription,
        selected = selected,
        accentColor = MaterialTheme.colorScheme.primary,
        tileSize = tileSize,
        iconSize = iconSize,
        cornerRadius = cornerRadius,
        modifier = modifier.graphicsLayer {
            scaleX = scale
            scaleY = scale
        }
    )
}

/**
 * Frosted Sapphire Glass surface card with luminous top-left specular border and subtle depth.
 */
@Composable
fun GlassSurfaceCard(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(20.dp),
    highlighted: Boolean = false,
    accentColor: Color = MaterialTheme.colorScheme.primary,
    content: @Composable BoxScope.() -> Unit
) {
    val isDark = isGlassDarkTheme()
    val bgBrush = when {
        highlighted && isDark -> Brush.linearGradient(
            colors = listOf(
                accentColor.copy(alpha = 0.26f),
                Color(0xFF102243).copy(alpha = 0.94f)
            )
        )
        highlighted -> Brush.linearGradient(
            colors = listOf(
                accentColor.copy(alpha = 0.14f),
                Color(0xFFF5FAFF)
            )
        )
        isDark -> Brush.linearGradient(
            colors = listOf(
                Color(0xFF152544).copy(alpha = 0.90f),
                Color(0xFF0E1A31).copy(alpha = 0.95f)
            )
        )
        else -> Brush.linearGradient(
            colors = listOf(
                Color(0xFFFFFFFF).copy(alpha = 0.96f),
                Color(0xFFE7F1FE).copy(alpha = 0.92f)
            )
        )
    }

    val borderBrush = when {
        highlighted -> Brush.linearGradient(
            colors = listOf(
                accentColor.copy(alpha = 0.72f),
                FrostedSkyMid.copy(alpha = 0.35f)
            )
        )
        isDark -> Brush.linearGradient(
            colors = listOf(
                FrostedSkyLight.copy(alpha = 0.28f),
                Color(0xFF1F3868).copy(alpha = 0.35f)
            )
        )
        else -> Brush.linearGradient(
            colors = listOf(
                Color.White,
                Color(0xFFB5D2F7)
            )
        )
    }

    Box(
        modifier = modifier
            .clip(shape)
            .background(bgBrush)
            .border(width = 1.dp, brush = borderBrush, shape = shape),
        content = content
    )
}

/**
 * Frosted Sapphire Glass Chip / Pill with 3D cobalt-to-azure active fill & specular frost rim.
 */
@Composable
fun GlassPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    cornerRadius: Dp = 14.dp
) {
    val isDark = isGlassDarkTheme()
    val shape = RoundedCornerShape(cornerRadius)
    val bgBrush = if (selected) {
        Brush.linearGradient(
            colors = listOf(CobaltBevelBright, CobaltBevelMid, CobaltBevelDeep)
        )
    } else if (isDark) {
        Brush.linearGradient(
            colors = listOf(Color(0xFF172848), Color(0xFF101D36))
        )
    } else {
        Brush.linearGradient(
            colors = listOf(Color(0xFFFFFFFF), Color(0xFFE2EEFD))
        )
    }
    val borderBrush = if (selected) {
        Brush.linearGradient(
            colors = listOf(Color.White.copy(alpha = 0.75f), FrostedSkyMid.copy(alpha = 0.45f))
        )
    } else if (isDark) {
        Brush.linearGradient(
            colors = listOf(FrostedSkyLight.copy(alpha = 0.28f), Color(0xFF213A69))
        )
    } else {
        Brush.linearGradient(
            colors = listOf(Color.White, Color(0xFFB8D4F7))
        )
    }
    val textColor = if (selected) {
        Color.White
    } else {
        MaterialTheme.colorScheme.onSurface
    }

    Box(
        modifier = modifier
            .heightIn(min = 38.dp)
            .clip(shape)
            .background(bgBrush)
            .border(width = 1.dp, brush = borderBrush, shape = shape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 13.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            if (icon != null) {
                Box(
                    modifier = Modifier
                        .size(20.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(
                            if (selected) {
                                Color.White.copy(alpha = 0.22f)
                            } else {
                                MaterialTheme.colorScheme.primary.copy(alpha = if (isDark) 0.22f else 0.14f)
                            }
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        modifier = Modifier.size(13.dp),
                        tint = if (selected) Color.White else MaterialTheme.colorScheme.primary
                    )
                }
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                color = textColor,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/**
 * Frosted Glacial-Cyan Ad-Shield Status Badge used in Top Bars & Player Headers.
 */
@Composable
fun GlassShieldBadge(
    label: String,
    active: Boolean,
    modifier: Modifier = Modifier
) {
    val isDark = isGlassDarkTheme()
    val containerColor = when {
        active && isDark -> Color(0xFF0D2D4C)
        active -> Color(0xFFD8F0FF)
        else -> MaterialTheme.colorScheme.surfaceVariant
    }
    val borderColor = when {
        active -> MaterialTheme.colorScheme.secondary.copy(alpha = if (isDark) 0.58f else 0.45f)
        else -> MaterialTheme.colorScheme.outline
    }
    Surface(
        color = containerColor,
        shape = RoundedCornerShape(50),
        border = BorderStroke(1.dp, borderColor),
        modifier = modifier
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(18.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(
                        if (active) {
                            Brush.linearGradient(
                                listOf(CobaltBevelBright, MaterialTheme.colorScheme.secondary)
                            )
                        } else {
                            Brush.linearGradient(
                                listOf(
                                    MaterialTheme.colorScheme.surfaceContainerHigh,
                                    MaterialTheme.colorScheme.surfaceContainerHigh
                                )
                            )
                        }
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Filled.Shield,
                    contentDescription = null,
                    modifier = Modifier.size(11.dp),
                    tint = if (active) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                color = if (active) {
                    MaterialTheme.colorScheme.onSecondaryContainer
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                }
            )
        }
    }
}
