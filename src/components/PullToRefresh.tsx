import React, { useRef, useState, useCallback, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
  className?: string;
}

const PULL_THRESHOLD = 64;
const MAX_PULL_DISTANCE = 112;

/**
 * YouTube Mobile-style Pull-to-Refresh wrapper.
 * Activates only when scrolled to the very top (scrollY <= 2) and pulling downward.
 * Supports touch gestures on mobile AND vertical mouse-drag at the top in desktop previews,
 * while never interfering with horizontal carousels or normal scrolling.
 */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  children,
  className = '',
}) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const lockedHorizontalRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const refreshingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  const isAtTop = () => {
    const winScroll = window.scrollY || document.documentElement.scrollTop || 0;
    return winScroll <= 2;
  };

  const triggerRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    setPullDistance(54);
    pullDistanceRef.current = 54;

    const startedAt = Date.now();
    try {
      await Promise.resolve(onRefresh());
    } finally {
      const elapsed = Date.now() - startedAt;
      const minSpinMs = 520;
      if (elapsed < minSpinMs) {
        await new Promise((resolve) => window.setTimeout(resolve, minSpinMs - elapsed));
      }
      refreshingRef.current = false;
      setRefreshing(false);
      setPullDistance(0);
      pullDistanceRef.current = 0;
    }
  }, [onRefresh]);

  const beginDrag = useCallback((clientX: number, clientY: number) => {
    if (refreshingRef.current || !isAtTop()) return;
    startXRef.current = clientX;
    startYRef.current = clientY;
    pullingRef.current = false;
    lockedHorizontalRef.current = false;
  }, []);

  const moveDrag = useCallback((clientX: number, clientY: number, preventDefault?: () => void) => {
    if (refreshingRef.current || startYRef.current === null || startXRef.current === null) return;
    if (lockedHorizontalRef.current) return;

    const dy = clientY - startYRef.current;
    const dx = clientX - startXRef.current;

    if (!pullingRef.current) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        lockedHorizontalRef.current = true;
        return;
      }
      if (dy > 8 && isAtTop()) {
        pullingRef.current = true;
      } else if (dy < -4) {
        startYRef.current = null;
        startXRef.current = null;
        return;
      } else {
        return;
      }
    }

    if (dy <= 0) {
      pullDistanceRef.current = 0;
      setPullDistance(0);
      return;
    }

    if (preventDefault) preventDefault();

    // Smooth rubber-band damping curve (feels like iOS / YouTube Android swipe refresh)
    const damped = Math.min(MAX_PULL_DISTANCE, Math.pow(dy, 0.86) * 0.92);
    pullDistanceRef.current = damped;
    setPullDistance(damped);
  }, []);

  const endDrag = useCallback(() => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    startXRef.current = null;
    lockedHorizontalRef.current = false;

    if (!pullingRef.current) return;
    pullingRef.current = false;

    if (pullDistanceRef.current >= PULL_THRESHOLD) {
      void triggerRefresh();
    } else {
      pullDistanceRef.current = 0;
      setPullDistance(0);
    }
  }, [triggerRefresh]);

  // Attach native non-passive touchmove listener so pulling downward at scrollY=0 cleanly prevents browser overscroll clash
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      beginDrag(e.touches[0].clientX, e.touches[0].clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      moveDrag(e.touches[0].clientX, e.touches[0].clientY, () => {
        if (e.cancelable) e.preventDefault();
      });
    };

    const onTouchEnd = () => endDrag();

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [beginDrag, moveDrag, endDrag]);

  // Also support vertical mouse-drag at the top in desktop browser / mobile preview window
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [data-no-pull="true"]')) return;
    beginDrag(e.clientX, e.clientY);
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (startYRef.current === null) return;
      if ((e.buttons & 1) === 0) {
        endDrag();
        return;
      }
      moveDrag(e.clientX, e.clientY);
    };
    const onMouseUp = () => endDrag();

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [moveDrag, endDrag]);

  const progress = Math.min(1, pullDistance / PULL_THRESHOLD);
  const readyToRelease = pullDistance >= PULL_THRESHOLD;
  const showIndicator = pullDistance > 4 || refreshing;
  const indicatorY = refreshing ? 14 : Math.min(62, pullDistance - 24);

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      className={`relative overscroll-y-contain ${className}`}
    >
      {/* YouTube-style Floating Circular Pull-to-Refresh Spinner */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed left-1/2 z-40 flex items-center justify-center transition-opacity duration-150"
        style={{
          top: 'calc(env(safe-area-inset-top, 0px) + 56px)',
          opacity: showIndicator ? Math.min(1, progress * 1.35) : 0,
          transform: `translate(-50%, ${showIndicator ? indicatorY : -40}px) scale(${
            refreshing ? 1 : 0.72 + progress * 0.34
          })`,
          transition: pullingRef.current
            ? 'none'
            : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
        }}
      >
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,0.28)] border backdrop-blur-xl transition-colors ${
            readyToRelease || refreshing
              ? 'bg-white dark:bg-[#162033] border-[#339BFF]/65 text-[#1665F8] dark:text-[#4DA8FF]'
              : 'bg-white/95 dark:bg-[#141A26]/95 border-[#B3CFF5]/55 dark:border-white/15 text-[#465A7D] dark:text-[#A9B7D0]'
          }`}
        >
          <RefreshCw
            className={`w-[19px] h-[19px] ${refreshing ? 'animate-spin' : ''}`}
            style={
              refreshing
                ? undefined
                : {
                    transform: `rotate(${Math.round(progress * 280)}deg)`,
                  }
            }
          />
        </div>
      </div>

      {/* Subtle rubber-band content offset while pulling */}
      <div
        style={{
          transform: pullDistance > 0 ? `translateY(${Math.round(pullDistance * 0.45)}px)` : undefined,
          transition: pullingRef.current
            ? 'none'
            : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
};
