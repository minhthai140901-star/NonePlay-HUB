import React, { useEffect, useMemo } from 'react';

/**
 * Generates a mathematically accurate Snell's-law convex capsule refraction normal map
 * encoded as an RGBA PNG data URI for SVG <feDisplacementMap>.
 * Red channel = horizontal lens displacement, Green channel = vertical lens displacement.
 * Neutral (no displacement) = 128.
 * Steep curvature around the beveled perimeter creates real curved-mirror edge flow ("độ chảy"),
 * while gentle interior curvature produces subtle optical crystal magnification.
 */
function generateConvexCapsuleMap(width: number, height: number, bevelRatio = 0.24): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(width, height);
  const data = img.data;
  const r = height / 2;
  const leftCx = r;
  const rightCx = width - r;
  const cy = r;
  const bevelPx = Math.max(8, r * bevelRatio * 2.2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Signed distance to pill/capsule boundary
      const clampedX = Math.max(leftCx, Math.min(rightCx, x));
      const dx = x - clampedX;
      const dy = y - cy;
      const distFromSpine = Math.hypot(dx, dy);
      const distToEdge = r - distFromSpine;

      // Normalized outward normal vector of the capsule rim
      let nx = 0;
      let ny = 0;
      if (distFromSpine > 0.0001) {
        nx = dx / distFromSpine;
        ny = dy / distFromSpine;
      }

      // Interior gentle convex magnification + steep Fresnel curved bevel near the rim
      const centerNx = (x - width / 2) / (width / 2);
      const centerNy = (y - height / 2) / (height / 2);

      let dispX = centerNx * 0.22;
      let dispY = centerNy * 0.28;

      if (distToEdge < bevelPx) {
        // t goes from 0 (inner bevel start) -> 1 (glass edge)
        const t = Math.max(0, Math.min(1, 1 - distToEdge / bevelPx));
        // Cubic curved glass profile (Snell refraction accelerates sharply at grazing rim)
        const curve = t * t * (2.6 - 1.3 * t);
        // Pull edge pixels sharply inward/along the curved bevel like a thick water/glass meniscus
        dispX -= nx * curve * 0.96;
        dispY -= ny * curve * 0.96;
      }

      // Subtle organic liquid ripple harmonics so moving content shimmers like liquid glass
      const wave =
        Math.sin((x / width) * Math.PI * 5) * Math.cos((y / height) * Math.PI * 3) * 0.055;
      dispX += wave;
      dispY -= wave * 0.7;

      const idx = (y * width + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(128 + dispX * 124)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dispY * 124)));
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Generates a spherical crystal marble / water droplet normal map for circular orbs & shortcut bubble.
 */
function generateSphericalOrbMap(size: number): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x - half) / half;
      const v = (y - half) / half;
      const rad = Math.hypot(u, v);

      let dispX = 0;
      let dispY = 0;
      if (rad > 0.0001 && rad <= 1.02) {
        const clamped = Math.min(1, rad);
        // Spherical lens Snell refraction: center magnifies, rim bends sharply
        const edgeFactor = Math.pow(clamped, 2.4);
        const mag = 0.32 * clamped - 0.98 * edgeFactor;
        dispX = (u / rad) * mag;
        dispY = (v / rad) * mag;
      }

      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(128 + dispX * 124)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dispY * 124)));
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Mounts real GPU-accelerated SVG optical refraction filters (feDisplacementMap + deep frost blur
 * + subtle prismatic RGB dispersion + luminous saturation) for iOS 26 Liquid Glass surfaces.
 * Also binds a lightweight rAF scroll listener to drive smooth caustic mirror light flow
 * (`--glass-sheen-x`) as content passes underneath the glass.
 */
export const LiquidGlassOptics: React.FC = () => {
  const maps = useMemo(() => {
    return {
      capsule: generateConvexCapsuleMap(260, 72, 0.28),
      miniPlayer: generateConvexCapsuleMap(320, 88, 0.24),
      orb: generateSphericalOrbMap(128),
    };
  }, []);

  useEffect(() => {
    // Enable Chromium SVG backdrop-filter refraction safely without breaking Safari/Firefox blur
    const ua = navigator.userAgent;
    const isChromium =
      /Chrome|Chromium|Edg|OPR|CriOS/.test(ua) && !/Firefox/.test(ua) && Boolean(maps.capsule);
    if (isChromium) {
      document.documentElement.classList.add('supports-liquid-refract');
    }

    // Drive smooth mirror-caustic sheen flow synced to page scroll
    let rafId = 0;
    const updateSheen = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      // Continuous organic mirror caustic sweep across the beveled rim
      const phase = ((Math.sin(y * 0.0085) + 1) * 0.5) * 100;
      const angle = 112 + Math.sin(y * 0.005) * 26;
      document.documentElement.style.setProperty('--glass-sheen-x', `${phase.toFixed(1)}%`);
      document.documentElement.style.setProperty('--glass-sheen-angle', `${angle.toFixed(1)}deg`);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateSheen);
      }
    };

    updateSheen();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      document.documentElement.classList.remove('supports-liquid-refract');
    };
  }, [maps.capsule]);

  if (!maps.capsule) return null;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      style={{
        position: 'fixed',
        width: 0,
        height: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <defs>
        {/* 1. Capsule Dock Optical Liquid Glass Filter: Deep Frost + Convex Rim Refraction + Prismatic Chromatic Edge */}
        <filter
          id="liquid-glass-capsule"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          colorInterpolationFilters="sRGB"
        >
          {/* Deep frosted Gaussian blur so thumbnails melt into luminous liquid clouds */}
          <feGaussianBlur in="SourceGraphic" stdDeviation="11" result="frosted" />
          {/* Load convex Snell's-law capsule lens normal map */}
          <feImage
            href={maps.capsule}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="lensMap"
          />
          {/* Primary curved-glass refraction distortion ("độ chảy" along glass edge) */}
          <feDisplacementMap
            in="frosted"
            in2="lensMap"
            scale="44"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
          {/* Subtle chromatic prismatic dispersion: shift Red slightly right, Blue slightly left */}
          <feOffset in="refracted" dx="1.8" dy="0.4" result="shiftR" />
          <feColorMatrix
            in="shiftR"
            type="matrix"
            values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result="redChan"
          />
          <feColorMatrix
            in="refracted"
            type="matrix"
            values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result="greenChan"
          />
          <feOffset in="refracted" dx="-1.8" dy="-0.4" result="shiftB" />
          <feColorMatrix
            in="shiftB"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
            result="blueChan"
          />
          <feBlend in="redChan" in2="greenChan" mode="screen" result="rg" />
          <feBlend in="rg" in2="blueChan" mode="screen" result="prismatic" />
          {/* Boost optical luminance & crystal vibrancy */}
          <feColorMatrix in="prismatic" type="saturate" values="2.1" result="vivid" />
          <feComponentTransfer in="vivid">
            <feFuncR type="linear" slope="1.08" intercept="0.015" />
            <feFuncG type="linear" slope="1.08" intercept="0.015" />
            <feFuncB type="linear" slope="1.1" intercept="0.02" />
          </feComponentTransfer>
        </filter>

        {/* 2. Spherical Liquid Glass Orb Filter (Floating Shortcut Bubble & Circular Controls) */}
        <filter
          id="liquid-glass-orb"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="9.5" result="frostedOrb" />
          <feImage
            href={maps.orb}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="orbMap"
          />
          <feDisplacementMap
            in="frostedOrb"
            in2="orbMap"
            scale="38"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refractedOrb"
          />
          <feColorMatrix in="refractedOrb" type="saturate" values="2.15" result="vividOrb" />
          <feComponentTransfer in="vividOrb">
            <feFuncR type="linear" slope="1.1" intercept="0.02" />
            <feFuncG type="linear" slope="1.1" intercept="0.02" />
            <feFuncB type="linear" slope="1.14" intercept="0.03" />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
};
