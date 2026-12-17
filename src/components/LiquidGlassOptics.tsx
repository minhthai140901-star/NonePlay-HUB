import React, { useEffect } from 'react';

/**
 * Drives lightweight rAF scroll-coupled caustic light flow (`--glass-sheen-x`, `--glass-sheen-angle`)
 * across all iOS 26 Liquid Glass surfaces without overriding Chromium's native GPU backdrop-filter blur.
 */
export const LiquidGlassOptics: React.FC = () => {
  useEffect(() => {
    let rafId = 0;
    const updateSheen = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      const phase = ((Math.sin(y * 0.008) + 1) * 0.5) * 100;
      const angle = 118 + Math.sin(y * 0.005) * 18;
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
    };
  }, []);

  return null;
};
