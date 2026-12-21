import { useEffect, useState } from 'react';
import type { RefreshRateMode } from '../types/video';

export interface DisplayProfile {
  detectedHz: number;
  effectiveHz: number;
  dpr: number;
  physicalWidth: number;
  physicalHeight: number;
  screenTier: 'SD/HD' | 'FHD' | '2K QHD' | '4K UHD';
  colorGamut: 'P3' | 'sRGB';
  hdrSupported: boolean;
  progressPollMs: number;
}

function snapToRefreshTier(measuredHz: number): number {
  if (!Number.isFinite(measuredHz) || measuredHz <= 0) return 60;
  if (measuredHz >= 134) return 144;
  if (measuredHz >= 108) return 120;
  if (measuredHz >= 80) return 90;
  return 60;
}

function classifyScreenTier(maxEdgePx: number): DisplayProfile['screenTier'] {
  if (maxEdgePx >= 3200) return '4K UHD';
  if (maxEdgePx >= 2200) return '2K QHD';
  if (maxEdgePx >= 1600) return 'FHD';
  return 'SD/HD';
}

function readStaticDisplayMetrics() {
  if (typeof window === 'undefined') {
    return {
      dpr: 1,
      physicalWidth: 1920,
      physicalHeight: 1080,
      screenTier: 'FHD' as const,
      colorGamut: 'sRGB' as const,
      hdrSupported: false,
    };
  }

  const dpr = Math.max(1, Math.min(4, Math.round((window.devicePixelRatio || 1) * 100) / 100));
  const physicalWidth = Math.round((window.screen?.width || window.innerWidth) * dpr);
  const physicalHeight = Math.round((window.screen?.height || window.innerHeight) * dpr);
  const maxEdge = Math.max(physicalWidth, physicalHeight);
  const colorGamut: 'P3' | 'sRGB' = window.matchMedia?.('(color-gamut: p3)').matches
    ? 'P3'
    : 'sRGB';
  const hdrSupported = Boolean(window.matchMedia?.('(dynamic-range: high)').matches);

  return {
    dpr,
    physicalWidth,
    physicalHeight,
    screenTier: classifyScreenTier(maxEdge),
    colorGamut,
    hdrSupported,
  };
}

/**
 * Adaptive 60–144Hz refresh-rate & multi-resolution display optimizer:
 * - Samples real display cadence via requestAnimationFrame (60 / 90 / 120 / 144Hz)
 * - Detects HiDPI / Retina / 2K / 4K, P3 wide color gamut, and HDR capabilities
 * - Dynamically tunes CSS motion scaling, Liquid Glass blur density, and player HUD sync interval
 */
export function useDisplayOptimization(
  refreshRateMode: RefreshRateMode,
  ecoModeEnabled: boolean
): DisplayProfile {
  const [detectedHz, setDetectedHz] = useState<number>(60);
  const [metrics, setMetrics] = useState(readStaticDisplayMetrics);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateMetrics = () => setMetrics(readStaticDisplayMetrics());
    window.addEventListener('resize', updateMetrics, { passive: true });
    window.addEventListener('orientationchange', updateMetrics);
    return () => {
      window.removeEventListener('resize', updateMetrics);
      window.removeEventListener('orientationchange', updateMetrics);
    };
  }, []);

  // Measure real hardware display refresh rate cleanly over ~24 frames without jank
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;

    let rafId = 0;
    let cancelled = false;

    const sampleRefreshRate = () => {
      const deltas: number[] = [];
      let lastTs = 0;
      let frames = 0;

      const step = (ts: number) => {
        if (cancelled) return;
        if (lastTs > 0) {
          const dt = ts - lastTs;
          // Ignore background tab spikes or duplicate timestamps
          if (dt >= 4.5 && dt <= 40) {
            deltas.push(dt);
          }
        }
        lastTs = ts;
        frames += 1;

        if (frames < 28 && deltas.length < 22) {
          rafId = window.requestAnimationFrame(step);
        } else if (deltas.length >= 6) {
          const sorted = [...deltas].sort((a, b) => a - b);
          // Use lower-quartile median to avoid transient frame drops skewing 120/144Hz panels down
          const qIdx = Math.max(0, Math.floor(sorted.length * 0.35));
          const representativeMs = sorted[qIdx];
          const measured = 1000 / representativeMs;
          setDetectedHz(snapToRefreshTier(measured));
        }
      };

      rafId = window.requestAnimationFrame(step);
    };

    sampleRefreshRate();

    const onVisibility = () => {
      if (!document.hidden) {
        sampleRefreshRate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const targetHz = ecoModeEnabled
    ? 60
    : refreshRateMode === 'adaptive'
      ? detectedHz
      : Math.min(Number(refreshRateMode) || 60, Math.max(60, detectedHz));

  const effectiveHz = Math.max(60, Math.min(144, targetHz));

  // Sync adaptive display CSS custom properties onto <html> for buttery 60–144Hz rendering
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    // Higher refresh rates support crisper, tighter spring response; 60Hz uses slightly gentler easing
    const motionScale =
      effectiveHz >= 144 ? '0.86' : effectiveHz >= 120 ? '0.92' : effectiveHz >= 90 ? '0.96' : '1';
    // Adaptive glass blur: ultra-crisp on 2K/4K HiDPI, lighter in Eco Mode to maintain 60–144fps
    const glassBlurScale = ecoModeEnabled ? '0.72' : metrics.dpr >= 2.5 ? '1.12' : '1';

    root.style.setProperty('--np-refresh-hz', String(effectiveHz));
    root.style.setProperty('--np-motion-scale', motionScale);
    root.style.setProperty('--np-glass-blur-scale', glassBlurScale);
    root.dataset.refreshHz = String(effectiveHz);
    root.dataset.displayTier = metrics.screenTier;
    root.dataset.ecoMotion = ecoModeEnabled ? 'true' : 'false';
  }, [effectiveHz, ecoModeEnabled, metrics.dpr, metrics.screenTier]);

  // Adaptive scrubber/timeline sync cadence matched to display Hz
  const progressPollMs =
    effectiveHz >= 120 ? 150 : effectiveHz >= 90 ? 220 : 350;

  return {
    detectedHz,
    effectiveHz,
    dpr: metrics.dpr,
    physicalWidth: metrics.physicalWidth,
    physicalHeight: metrics.physicalHeight,
    screenTier: metrics.screenTier,
    colorGamut: metrics.colorGamut,
    hdrSupported: metrics.hdrSupported,
    progressPollMs,
  };
}
