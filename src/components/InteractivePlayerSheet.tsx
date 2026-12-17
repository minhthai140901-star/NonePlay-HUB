import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  Maximize2,
  Minimize2,
  Play,
  Pause,
  SkipForward,
  X,
  FastForward,
  Rewind,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FitMode, VideoItem } from '../types/video';

interface InteractivePlayerSheetProps {
  video: VideoItem;
  fitMode: FitMode;
  miniCollapsed: boolean;
  hideCollapsedBanner?: boolean;
  isPlaying: boolean;
  brightnessPercent?: number;
  volumePercent?: number;
  onMiniCollapsedChange: (collapsed: boolean) => void;
  onFitModeChange: (mode: FitMode) => void;
  onTogglePlayPause: () => void;
  onSeekBy?: (seconds: number) => void;
  onHoldSpeedChange?: (active: boolean) => void;
  onBrightnessChange?: (val: number) => void;
  onVolumeChange?: (val: number) => void;
  onEnterPureFocus?: () => void;
  onNext: () => void;
  onClose?: () => void;
  onGestureToast: (message: string) => void;
  children: (state: {
    liveZoomScale: number | null;
    isGestureActive: boolean;
  }) => React.ReactNode;
}

type DragIntent =
  | 'idle'
  | 'minimize'
  | 'zoom'
  | 'expand'
  | 'miniDismiss'
  | 'pinch'
  | 'scrub'
  | 'brightness'
  | 'volume'
  | 'hold2x';

function rubberBand(value: number, limit: number, resistance = 0.35): number {
  if (Math.abs(value) <= limit) return value;
  const sign = value < 0 ? -1 : 1;
  const excess = Math.abs(value) - limit;
  return sign * (limit + Math.pow(excess, 0.72) * resistance * 8);
}

function triggerHaptic(ms = 12) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore unsupported browsers
  }
}

/**
 * Full iOS YouTube Gesture Suite + iOS 26 Liquid Glass Mini-Player Sheet:
 * - Swipe UP on video -> Elastic Zoom to Fill / Pure Focus Fullscreen
 * - Swipe DOWN on video -> 1:1 Finger-Tracked Minimize into iOS Liquid Glass Mini-Player
 * - 2-Finger Pinch Out/In -> Live Elastic Pinch-to-Zoom (16:9 <-> Phủ kín)
 * - Press & Hold (300ms) -> 2x Speed Boost while holding (auto-restores on release!)
 * - Double-Tap Left/Right -> Seek -10s / +10s with cumulative ripple (-20s, +30s...)
 * - Single Tap -> Play / Pause with frosted Liquid Glass center flash
 * - Horizontal Drag -> Slide-to-Seek scrubbing HUD
 * - Left Edge Vertical Drag -> Screen Brightness; Right Edge Vertical Drag -> Volume
 * - Mini-Player: Drag UP to spring expand, Swipe LEFT/RIGHT to dismiss!
 */
export const InteractivePlayerSheet: React.FC<InteractivePlayerSheetProps> = ({
  video,
  fitMode,
  miniCollapsed,
  hideCollapsedBanner = false,
  isPlaying,
  brightnessPercent = 100,
  volumePercent = 100,
  onMiniCollapsedChange,
  onFitModeChange,
  onTogglePlayPause,
  onSeekBy,
  onHoldSpeedChange,
  onBrightnessChange,
  onVolumeChange,
  onEnterPureFocus,
  onNext,
  onClose,
  onGestureToast,
  children,
}) => {
  const [intent, setIntent] = useState<DragIntent>('idle');
  const [dragY, setDragY] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [liveZoomScale, setLiveZoomScale] = useState<number | null>(null);
  const [springPulse, setSpringPulse] = useState(false);

  // iOS YouTube Interactive Gesture HUD States
  const [scrubSeconds, setScrubSeconds] = useState(0);
  const [hold2xActive, setHold2xActive] = useState(false);
  const [doubleTapFeedback, setDoubleTapFeedback] = useState<{
    side: 'left' | 'right';
    seconds: number;
    key: number;
  } | null>(null);
  const [centerFlash, setCenterFlash] = useState<{ type: 'play' | 'pause'; key: number } | null>(
    null
  );

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);
  const lastTimeRef = useRef(0);
  const velocityYRef = useRef(0);
  const velocityXRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);
  const gestureZoneRef = useRef<'left' | 'center' | 'right'>('center');
  const startBrightnessRef = useRef(brightnessPercent);
  const startVolumeRef = useRef(volumePercent);
  const didMoveRef = useRef(false);
  const intentRef = useRef<DragIntent>('idle');

  // Double-tap & long-press timers
  const holdTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const tapStreakRef = useRef(0);
  const rippleResetTimerRef = useRef<number | null>(null);

  // 2-finger pinch refs
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchBaseScaleRef = useRef<number>(1);

  const FILL_TARGET_SCALE = 1.22;

  const setIntentSynced = useCallback((next: DragIntent) => {
    intentRef.current = next;
    setIntent(next);
  }, []);

  const fireSpringPulse = useCallback(() => {
    setSpringPulse(true);
    window.setTimeout(() => setSpringPulse(false), 450);
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      if (singleTapTimerRef.current !== null) window.clearTimeout(singleTapTimerRef.current);
      if (rippleResetTimerRef.current !== null) window.clearTimeout(rippleResetTimerRef.current);
    };
  }, [clearHoldTimer]);

  // ==================== EXPANDED VIDEO GESTURES (iOS YOUTUBE SUITE) ====================
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (miniCollapsed || e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    lastXRef.current = e.clientX;
    lastYRef.current = e.clientY;
    lastTimeRef.current = performance.now();
    velocityYRef.current = 0;
    velocityXRef.current = 0;
    didMoveRef.current = false;
    startBrightnessRef.current = brightnessPercent;
    startVolumeRef.current = volumePercent;

    gestureZoneRef.current = relX < 0.18 ? 'left' : relX > 0.82 ? 'right' : 'center';

    // Arm iOS YouTube Press-and-Hold 2x Speed Boost (300ms)
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      if (activePointerIdRef.current !== null && !didMoveRef.current) {
        setIntentSynced('hold2x');
        setHold2xActive(true);
        triggerHaptic(18);
        onHoldSpeedChange?.(true);
      }
    }, 300);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || miniCollapsed) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;
    const now = performance.now();
    const dt = Math.max(1, now - lastTimeRef.current);
    velocityYRef.current = (e.clientY - lastYRef.current) / dt;
    velocityXRef.current = (e.clientX - lastXRef.current) / dt;
    lastXRef.current = e.clientX;
    lastYRef.current = e.clientY;
    lastTimeRef.current = now;

    // While holding 2x speed, ignore tiny finger jitters
    if (intentRef.current === 'hold2x') return;

    if (Math.hypot(dx, dy) > 8) {
      didMoveRef.current = true;
      clearHoldTimer();
    } else {
      return;
    }

    // Lock gesture intent on first decisive drag
    if (intentRef.current === 'idle') {
      if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 12) {
        setIntentSynced('scrub');
      } else if (gestureZoneRef.current === 'left' && onBrightnessChange && Math.abs(dy) > 12) {
        setIntentSynced('brightness');
      } else if (gestureZoneRef.current === 'right' && onVolumeChange && Math.abs(dy) > 12) {
        setIntentSynced('volume');
      } else if (dy > 8) {
        setIntentSynced('minimize');
      } else if (dy < -8) {
        setIntentSynced('zoom');
      }
    }

    const currentIntent = intentRef.current;
    if (currentIntent === 'minimize') {
      setLiveZoomScale(null);
      setDragY(rubberBand(Math.max(0, dy), 230, 0.32));
    } else if (currentIntent === 'zoom') {
      setDragY(0);
      const base = fitMode === 'fill' ? FILL_TARGET_SCALE : 1;
      const pullRatio = Math.min(1.6, Math.abs(Math.min(0, dy)) / 135);
      const nextScale =
        fitMode === 'fit'
          ? 1 + Math.pow(pullRatio, 0.85) * 0.32
          : base + Math.pow(pullRatio, 0.78) * 0.16;
      setLiveZoomScale(Math.min(1.44, nextScale));
    } else if (currentIntent === 'scrub') {
      const secs = Math.round(dx / 6.5);
      setScrubSeconds(secs);
    } else if (currentIntent === 'brightness' && onBrightnessChange) {
      const delta = Math.round((-dy / 160) * 70);
      const next = Math.max(30, Math.min(100, Math.round((startBrightnessRef.current + delta) / 5) * 5));
      onBrightnessChange(next);
    } else if (currentIntent === 'volume' && onVolumeChange) {
      const delta = Math.round((-dy / 160) * 100);
      const next = Math.max(0, Math.min(100, Math.round((startVolumeRef.current + delta) / 5) * 5));
      onVolumeChange(next);
    }
  };

  const finishStageGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    clearHoldTimer();

    const currentIntent = intentRef.current;

    // 1. Release 2x Hold Speed Boost
    if (currentIntent === 'hold2x') {
      setHold2xActive(false);
      onHoldSpeedChange?.(false);
      setIntentSynced('idle');
      triggerHaptic(8);
      return;
    }

    // 2. Tap / Double-Tap Seek (-10s / +10s) when finger didn't drag
    if (!didMoveRef.current && currentIntent === 'idle') {
      const rect = e.currentTarget.getBoundingClientRect();
      const side: 'left' | 'right' = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
      const now = performance.now();
      const prevTap = lastTapRef.current;

      if (prevTap && now - prevTap.time < 320 && prevTap.side === side) {
        // Double-Tap detected! Cancel pending single-tap play/pause
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        tapStreakRef.current += 10;
        const delta = side === 'left' ? -10 : 10;
        onSeekBy?.(delta);
        triggerHaptic(12);
        setDoubleTapFeedback({ side, seconds: tapStreakRef.current, key: Date.now() });
        lastTapRef.current = { time: now, side };

        if (rippleResetTimerRef.current !== null) window.clearTimeout(rippleResetTimerRef.current);
        rippleResetTimerRef.current = window.setTimeout(() => {
          setDoubleTapFeedback(null);
          tapStreakRef.current = 0;
        }, 680);
      } else {
        // First tap -> wait briefly to distinguish from double-tap, then toggle Play/Pause
        lastTapRef.current = { time: now, side };
        tapStreakRef.current = 0;
        if (singleTapTimerRef.current !== null) window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = window.setTimeout(() => {
          onTogglePlayPause();
          setCenterFlash({ type: isPlaying ? 'pause' : 'play', key: Date.now() });
          window.setTimeout(() => setCenterFlash(null), 580);
        }, 235);
      }
      return;
    }

    // 3. Commit Minimize (Swipe Down)
    if (currentIntent === 'minimize') {
      const shouldMinimize = dragY > 74 || velocityYRef.current > 0.52;
      setIntentSynced('idle');
      setDragY(0);
      if (shouldMinimize) {
        triggerHaptic(14);
        fireSpringPulse();
        onMiniCollapsedChange(true);
        onGestureToast('Đã thu nhỏ xuống thanh Liquid Glass • Kéo lên để mở lại');
      } else {
        triggerHaptic(8);
        fireSpringPulse();
      }
      return;
    }

    // 4. Commit Zoom / Pure Focus (Swipe Up)
    if (currentIntent === 'zoom') {
      const currentScale = liveZoomScale ?? (fitMode === 'fill' ? FILL_TARGET_SCALE : 1);
      const fastSwipeUp = velocityYRef.current < -0.45;
      setIntentSynced('idle');
      setLiveZoomScale(null);

      if (fitMode === 'fit' && (currentScale > 1.11 || fastSwipeUp)) {
        triggerHaptic(14);
        fireSpringPulse();
        onFitModeChange('fill');
        onGestureToast('Phóng to phủ kín màn hình • Vuốt lên lần nữa để Toàn màn hình');
      } else if (fitMode === 'fill' && (currentScale > 1.32 || fastSwipeUp) && onEnterPureFocus) {
        triggerHaptic(16);
        fireSpringPulse();
        onEnterPureFocus();
        onGestureToast('Toàn màn hình tập trung tuyệt đối');
      } else {
        triggerHaptic(8);
        fireSpringPulse();
      }
      return;
    }

    // 5. Commit Horizontal Scrub Seek
    if (currentIntent === 'scrub') {
      if (Math.abs(scrubSeconds) >= 2) {
        onSeekBy?.(scrubSeconds);
        triggerHaptic(12);
        onGestureToast(
          scrubSeconds > 0 ? `Tua tới +${scrubSeconds} giây` : `Tua lùi ${scrubSeconds} giây`
        );
      }
      setScrubSeconds(0);
      setIntentSynced('idle');
      return;
    }

    // 6. Finish Brightness / Volume edge slide
    setIntentSynced('idle');
    setDragY(0);
    setLiveZoomScale(null);
  };

  // ==================== 2-FINGER PINCH-TO-ZOOM (iOS YOUTUBE) ====================
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (miniCollapsed || e.touches.length !== 2) return;
    clearHoldTimer();
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    pinchStartDistRef.current = Math.hypot(dx, dy);
    pinchBaseScaleRef.current = fitMode === 'fill' ? FILL_TARGET_SCALE : 1;
    setIntentSynced('pinch');
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchStartDistRef.current === null || e.touches.length !== 2) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const dist = Math.hypot(dx, dy);
    const ratio = dist / Math.max(20, pinchStartDistRef.current);
    const rawScale = pinchBaseScaleRef.current * ratio;

    let elasticScale = rawScale;
    if (rawScale < 1) {
      elasticScale = 1 - Math.pow(1 - rawScale, 0.7) * 0.16;
    } else if (rawScale > FILL_TARGET_SCALE) {
      elasticScale = FILL_TARGET_SCALE + Math.pow(rawScale - FILL_TARGET_SCALE, 0.72) * 0.24;
    }
    setLiveZoomScale(Math.max(0.84, Math.min(1.46, elasticScale)));
  };

  const handleTouchEnd = () => {
    if (pinchStartDistRef.current === null) return;
    pinchStartDistRef.current = null;
    const finalScale = liveZoomScale ?? (fitMode === 'fill' ? FILL_TARGET_SCALE : 1);
    setIntentSynced('idle');
    setLiveZoomScale(null);

    const midpoint = (1 + FILL_TARGET_SCALE) / 2;
    if (finalScale >= midpoint) {
      triggerHaptic(14);
      fireSpringPulse();
      if (fitMode !== 'fill') {
        onFitModeChange('fill');
        onGestureToast('Phóng to phủ kín màn hình');
      }
    } else {
      triggerHaptic(12);
      fireSpringPulse();
      if (fitMode !== 'fit') {
        onFitModeChange('fit');
        onGestureToast('Thu về khung chuẩn 16:9');
      }
    }
  };

  // ==================== MINI-PLAYER GESTURES (DRAG UP TO EXPAND / SWIPE SIDE TO DISMISS) ====================
  const handleMiniPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!miniCollapsed || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button[data-mini-action="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    lastXRef.current = e.clientX;
    lastYRef.current = e.clientY;
    lastTimeRef.current = performance.now();
    velocityYRef.current = 0;
    velocityXRef.current = 0;
    didMoveRef.current = false;
  };

  const handleMiniPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !miniCollapsed) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;
    const now = performance.now();
    const dt = Math.max(1, now - lastTimeRef.current);
    velocityYRef.current = (e.clientY - lastYRef.current) / dt;
    velocityXRef.current = (e.clientX - lastXRef.current) / dt;
    lastXRef.current = e.clientX;
    lastYRef.current = e.clientY;
    lastTimeRef.current = now;

    if (Math.hypot(dx, dy) > 6) {
      didMoveRef.current = true;
      if (intentRef.current === 'idle') {
        if (Math.abs(dx) > Math.abs(dy) * 1.25 && onClose) {
          setIntentSynced('miniDismiss');
        } else {
          setIntentSynced('expand');
        }
      }
    }

    if (intentRef.current === 'expand') {
      setDragX(0);
      setDragY(rubberBand(dy, 150, 0.28));
    } else if (intentRef.current === 'miniDismiss') {
      setDragY(0);
      setDragX(dx);
    }
  };

  const finishMiniGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;

    const currentIntent = intentRef.current;
    if (currentIntent === 'miniDismiss' && onClose) {
      const shouldClose = Math.abs(dragX) > 105 || Math.abs(velocityXRef.current) > 0.65;
      setIntentSynced('idle');
      setDragX(0);
      if (shouldClose) {
        triggerHaptic(14);
        onClose();
      } else {
        triggerHaptic(8);
      }
      return;
    }

    const shouldExpand = !didMoveRef.current || dragY < -42 || velocityYRef.current < -0.42;
    setIntentSynced('idle');
    setDragY(0);
    setDragX(0);

    if (shouldExpand) {
      triggerHaptic(14);
      fireSpringPulse();
      onMiniCollapsedChange(false);
    } else {
      triggerHaptic(8);
    }
  };

  // Live 1:1 finger-following transforms
  const minimizeProgress = intent === 'minimize' ? Math.max(0, Math.min(1.15, dragY / 220)) : 0;
  const expandedScale = intent === 'minimize' ? Math.max(0.62, 1 - minimizeProgress * 0.34) : 1;
  const expandedTranslateY = intent === 'minimize' ? dragY : 0;
  const expandedRadius = intent === 'minimize' ? Math.round(minimizeProgress * 26) : 0;
  const willCommitMinimize = intent === 'minimize' && dragY > 74;

  const expandProgress = intent === 'expand' ? Math.max(0, Math.min(1.1, -dragY / 140)) : 0;
  const miniScale = intent === 'expand' ? 1 + expandProgress * 0.065 : 1;
  const miniTranslateY = intent === 'expand' ? dragY : 0;
  const miniTranslateX = intent === 'miniDismiss' ? dragX : 0;
  const miniOpacity =
    intent === 'miniDismiss' ? Math.max(0.35, 1 - Math.abs(dragX) / 240) : 1;

  const isGestureActive = intent !== 'idle';
  const willCommitZoom =
    (intent === 'zoom' || intent === 'pinch') &&
    (liveZoomScale ?? 1) >= (1 + FILL_TARGET_SCALE) / 2;

  return (
    <div className="relative">
      {miniCollapsed && !hideCollapsedBanner && (
        <div className="mb-2 mx-4 lg:mx-0 px-4 py-3 rounded-2xl bg-[#0D1629] border border-slate-700/45 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-300">Đang phát ở chế độ thu nhỏ</p>
            <p className="text-xs text-slate-400 truncate">
              Kéo thanh phát Liquid Glass lên để bung khung 16:9
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              fireSpringPulse();
              onMiniCollapsedChange(false);
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 active:scale-95 transition-all"
          >
            Mở rộng
          </button>
        </div>
      )}

      {/* Persistent Container: Expanded Video Stage OR iOS 26 Liquid Glass Mini-Player (never unmounts iframe!) */}
      <div
        onPointerDown={(e) => {
          if (miniCollapsed) {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
            e.currentTarget.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
            e.currentTarget.style.setProperty('--glint-opacity', '1');
            handleMiniPointerDown(e);
          }
        }}
        onPointerMove={(e) => {
          if (miniCollapsed) {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
            e.currentTarget.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
            e.currentTarget.style.setProperty('--glint-opacity', '1');
            handleMiniPointerMove(e);
          }
        }}
        onPointerLeave={(e) => {
          if (miniCollapsed) {
            e.currentTarget.style.setProperty('--glint-opacity', '0');
          }
        }}
        onPointerUp={miniCollapsed ? finishMiniGesture : undefined}
        onPointerCancel={miniCollapsed ? finishMiniGesture : undefined}
        className={
          miniCollapsed
            ? `pointer-events-auto liquid-glass fixed inset-x-3 sm:inset-x-0 sm:mx-auto sm:w-[440px] bottom-[calc(74px+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(80px+env(safe-area-inset-bottom,0px))] lg:left-auto lg:right-6 lg:mx-0 lg:bottom-6 lg:w-[416px] z-40 rounded-[24px] sm:rounded-[26px] p-2 pr-2.5 flex items-center gap-2.5 touch-none cursor-grab active:cursor-grabbing ${
                springPulse ? 'animate-spring-pop' : ''
              }`
            : `relative w-full bg-black lg:rounded-2xl overflow-hidden shadow-2xl shadow-black/60 border-b lg:border border-[#2D3A54]/60 will-change-transform ${
                springPulse ? 'animate-spring-pop' : ''
              }`
        }
        style={
          miniCollapsed
            ? {
                transform: `translate3d(${miniTranslateX}px, ${miniTranslateY}px, 0) scale(${miniScale})`,
                opacity: miniOpacity,
                transition:
                  intent === 'expand' || intent === 'miniDismiss'
                    ? 'none'
                    : 'transform 460ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 220ms ease',
              }
            : {
                transform: `translate3d(0, ${expandedTranslateY}px, 0) scale(${expandedScale})`,
                borderRadius: expandedRadius > 0 ? `${expandedRadius}px` : undefined,
                transition:
                  intent === 'minimize'
                    ? 'none'
                    : 'transform 480ms cubic-bezier(0.34, 1.56, 0.64, 1), border-radius 360ms ease',
              }
        }
      >
        {/* Sleek top pill handle on expanded player (also draggable up/down) */}
        {!miniCollapsed && (
          <div
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={finishStageGesture}
            onPointerCancel={finishStageGesture}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            role="slider"
            aria-label="Vuốt lên phóng to, kéo xuống thu gọn trình phát"
            aria-valuetext={fitMode === 'fill' ? 'Phủ kín' : 'Chuẩn 16:9'}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') {
                onFitModeChange('fill');
                fireSpringPulse();
              } else if (e.key === 'ArrowDown') {
                onMiniCollapsedChange(true);
              }
            }}
            className="relative z-30 w-full h-7 bg-[#080C15] hover:bg-[#0D1426] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing select-none group"
          >
            <div className="w-11 h-1.5 rounded-full bg-white/30 group-hover:bg-[#339BFF]/90 group-active:w-14 group-active:bg-[#38D4FF] transition-all duration-200" />
          </div>
        )}

        {/* Video Frame Slot (full-width when expanded; crisp compact 72px glass-framed artwork when mini) */}
        <div
          className={
            miniCollapsed
              ? 'relative w-[72px] sm:w-[80px] aspect-video shrink-0 rounded-[14px] overflow-hidden bg-black ring-1 ring-white/25 shadow-md'
              : 'relative w-full'
          }
          onTouchStart={!miniCollapsed ? handleTouchStart : undefined}
          onTouchMove={!miniCollapsed ? handleTouchMove : undefined}
          onTouchEnd={!miniCollapsed ? handleTouchEnd : undefined}
        >
          {children({ liveZoomScale, isGestureActive })}

          {/* Full iOS YouTube Touch Gesture Surface covering upper 76% of video (leaves bottom 52px YouTube scrubber 100% clickable!) */}
          {!miniCollapsed && (
            <div
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={finishStageGesture}
              onPointerCancel={finishStageGesture}
              aria-hidden="true"
              className="absolute inset-x-0 top-0 bottom-[52px] z-20 touch-none cursor-pointer"
            />
          )}

          {/* 1. iOS YouTube Hold-for-2x Speed Boost Pill */}
          {hold2xActive && !miniCollapsed && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-40">
              <div className="liquid-glass-hud px-4 py-1.5 rounded-full text-xs font-bold text-white flex items-center gap-1.5 animate-spring-pop">
                <span className="font-mono text-[#38D4FF]">2x</span>
                <span>Đang tua nhanh</span>
                <FastForward className="w-3.5 h-3.5 text-[#38D4FF] animate-pulse" />
              </div>
            </div>
          )}

          {/* 2. iOS YouTube Double-Tap Left / Right -10s / +10s Frosted Arc Ripple */}
          {doubleTapFeedback && !miniCollapsed && (
            <div
              key={doubleTapFeedback.key}
              className={`pointer-events-none absolute inset-y-0 z-40 w-[44%] flex items-center justify-center overflow-hidden ${
                doubleTapFeedback.side === 'left'
                  ? 'left-0 rounded-r-[120px]'
                  : 'right-0 rounded-l-[120px]'
              }`}
            >
              <div className="absolute inset-0 bg-white/18 backdrop-blur-md animate-tap-ripple" />
              <div className="relative z-10 flex flex-col items-center gap-1 text-white drop-shadow-md">
                {doubleTapFeedback.side === 'left' ? (
                  <Rewind className="w-6 h-6 fill-white" />
                ) : (
                  <FastForward className="w-6 h-6 fill-white" />
                )}
                <span className="font-mono text-xs font-bold tabular-nums">
                  {doubleTapFeedback.side === 'left'
                    ? `-${doubleTapFeedback.seconds} giây`
                    : `+${doubleTapFeedback.seconds} giây`}
                </span>
              </div>
            </div>
          )}

          {/* 3. Single-Tap Play/Pause Center Liquid Glass Pop */}
          {centerFlash && !miniCollapsed && (
            <div
              key={centerFlash.key}
              className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center"
            >
              <div className="liquid-glass-hud w-14 h-14 rounded-full flex items-center justify-center text-white animate-center-pop">
                {centerFlash.type === 'pause' ? (
                  <Pause className="w-6 h-6 fill-white" />
                ) : (
                  <Play className="w-6 h-6 fill-white translate-x-0.5" />
                )}
              </div>
            </div>
          )}

          {/* 4. Horizontal Slide-to-Seek Scrub HUD */}
          {intent === 'scrub' && !miniCollapsed && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
              <div className="liquid-glass-hud px-4 py-2 rounded-2xl text-xs font-bold text-white flex items-center gap-2">
                {scrubSeconds >= 0 ? (
                  <FastForward className="w-4 h-4 text-[#38D4FF]" />
                ) : (
                  <Rewind className="w-4 h-4 text-[#38D4FF]" />
                )}
                <span className="font-mono tabular-nums text-sm">
                  {scrubSeconds >= 0 ? `+${scrubSeconds}s` : `${scrubSeconds}s`}
                </span>
                <span className="text-white/75">• Thả tay để tua</span>
              </div>
            </div>
          )}

          {/* 5. Left Edge Vertical Brightness Liquid Glass Meter */}
          {intent === 'brightness' && !miniCollapsed && (
            <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-40">
              <div className="liquid-glass-hud px-3 py-3 rounded-2xl flex flex-col items-center gap-2 text-white">
                <Sun className="w-4 h-4 text-[#8DA2FF]" />
                <div className="w-1.5 h-20 rounded-full bg-white/20 overflow-hidden flex items-end">
                  <div
                    className="w-full rounded-full bg-gradient-to-t from-[#339BFF] to-[#8DA2FF]"
                    style={{ height: `${((brightnessPercent - 30) / 70) * 100}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  {brightnessPercent}%
                </span>
              </div>
            </div>
          )}

          {/* 6. Right Edge Vertical Volume Liquid Glass Meter */}
          {intent === 'volume' && !miniCollapsed && (
            <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 z-40">
              <div className="liquid-glass-hud px-3 py-3 rounded-2xl flex flex-col items-center gap-2 text-white">
                {volumePercent === 0 ? (
                  <VolumeX className="w-4 h-4 text-[#FF6B7A]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#38D4FF]" />
                )}
                <div className="w-1.5 h-20 rounded-full bg-white/20 overflow-hidden flex items-end">
                  <div
                    className="w-full rounded-full bg-gradient-to-t from-[#1665F8] to-[#38D4FF]"
                    style={{ height: `${volumePercent}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  {volumePercent}%
                </span>
              </div>
            </div>
          )}

          {/* 7. Live Finger-Following Minimize HUD (Swipe Down) */}
          {intent === 'minimize' && !miniCollapsed && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex justify-center">
              <div
                className={`liquid-glass-hud px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  willCommitMinimize ? 'text-[#38D4FF]' : 'text-white'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>{willCommitMinimize ? 'Thả tay để thu nhỏ Liquid Glass' : 'Kéo xuống để thu nhỏ'}</span>
              </div>
            </div>
          )}

          {/* 8. Live Finger-Following Zoom / Pinch HUD (Swipe Up / 2-Finger Pinch) */}
          {(intent === 'zoom' || intent === 'pinch') && liveZoomScale !== null && !miniCollapsed && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
              <div className="liquid-glass-hud px-4 py-2 rounded-2xl text-xs font-semibold text-white flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-[#38D4FF]" />
                <span className="font-mono tabular-nums">{liveZoomScale.toFixed(2)}x</span>
                <span>•</span>
                <span>
                  {liveZoomScale > 1.32 && fitMode === 'fill'
                    ? 'Thả để Toàn màn hình'
                    : willCommitZoom
                      ? 'Thả để phủ kín'
                      : 'Thu về 16:9'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* ==================== iOS 26 LIQUID GLASS MINI-PLAYER CONTENT ==================== */}
        {miniCollapsed && (
          <>
            {/* Subtle top center liquid grab pill */}
            <div className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-full bg-[#0B162C]/20 dark:bg-white/30" />

            <div className="flex-1 min-w-0 py-0.5">
              <p className="text-[13px] font-bold text-[#0B162C] dark:text-white truncate leading-snug">
                {video.title}
              </p>
              <p className="text-[11px] font-medium text-[#314466] dark:text-white/70 truncate mt-0.5">
                {video.channelName}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-mini-action="true"
                onClick={onTogglePlayPause}
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát tiếp'}
                className="liquid-glass-orb w-9 h-9 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-90 transition-transform"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current translate-x-0.5" />}
              </button>
              <button
                type="button"
                data-mini-action="true"
                onClick={onNext}
                aria-label="Video tiếp theo"
                className="liquid-glass-orb w-9 h-9 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-90 transition-transform"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
              {onClose && (
                <button
                  type="button"
                  data-mini-action="true"
                  onClick={onClose}
                  aria-label="Đóng trình phát thu nhỏ"
                  className="liquid-glass-orb w-8 h-8 rounded-full text-[#465A7D] dark:text-white/80 hover:text-[#FF5A6E] flex items-center justify-center active:scale-90 transition-transform"
                >
                  <X className="w-3.5 h-3.5 stroke-[2.3]" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
