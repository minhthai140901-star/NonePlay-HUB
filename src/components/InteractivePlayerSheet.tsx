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
import { formatVideoTimestamp } from './YouTubeScrubberBar';

interface InteractivePlayerSheetProps {
  video: VideoItem;
  fitMode: FitMode;
  miniCollapsed: boolean;
  isFullscreenMode?: boolean;
  isRotatedLandscape?: boolean;
  hideCollapsedBanner?: boolean;
  isPlaying: boolean;
  currentTime?: number;
  duration?: number;
  brightnessPercent?: number;
  volumePercent?: number;
  onMiniCollapsedChange: (collapsed: boolean) => void;
  onFitModeChange: (mode: FitMode) => void;
  onTogglePlayPause: () => void;
  onSeekBy?: (seconds: number) => void;
  onSeekTo?: (seconds: number) => void;
  onScrubPreviewChange?: (previewSec: number | null) => void;
  onHoldSpeedChange?: (active: boolean) => void;
  onBrightnessChange?: (val: number) => void;
  onVolumeChange?: (val: number) => void;
  onEnterPureFocus?: () => void;
  onExitPureFocus?: () => void;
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
  isFullscreenMode = false,
  isRotatedLandscape = false,
  hideCollapsedBanner = false,
  isPlaying,
  currentTime = 0,
  duration = 0,
  brightnessPercent = 100,
  volumePercent = 100,
  onMiniCollapsedChange,
  onFitModeChange,
  onTogglePlayPause,
  onSeekBy,
  onSeekTo,
  onScrubPreviewChange,
  onHoldSpeedChange,
  onBrightnessChange,
  onVolumeChange,
  onEnterPureFocus,
  onExitPureFocus,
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
  const [scrubTargetTime, setScrubTargetTime] = useState<number | null>(null);
  const [hold2xActive, setHold2xActive] = useState(false);
  const [doubleTapFeedback, setDoubleTapFeedback] = useState<{
    side: 'left' | 'right';
    seconds: number;
    key: number;
  } | null>(null);
  const [centerFlash, setCenterFlash] = useState<{ type: 'play' | 'pause'; key: number } | null>(
    null
  );

  // Authentic YouTube Mobile Floating Miniplayer (PiP-style, 4-corner magnetic docking + live viewport tracking)
  const [miniCorner, setMiniCorner] = useState<'br' | 'bl' | 'tr' | 'tl'>('br');
  const [miniDragOffset, setMiniDragOffset] = useState<{ x: number; y: number } | null>(null);
  const [miniViewport, setMiniViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const miniCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!miniCollapsed) return;
    const syncVp = () => {
      const vv = window.visualViewport;
      setMiniViewport({
        w: vv ? vv.width : window.innerWidth,
        h: vv ? vv.height : window.innerHeight,
      });
    };
    syncVp();
    window.addEventListener('resize', syncVp, { passive: true });
    window.addEventListener('orientationchange', syncVp, { passive: true });
    window.visualViewport?.addEventListener('resize', syncVp);
    return () => {
      window.removeEventListener('resize', syncVp);
      window.removeEventListener('orientationchange', syncVp);
      window.visualViewport?.removeEventListener('resize', syncVp);
    };
  }, [miniCollapsed]);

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
  const scrubStartTimeRef = useRef(0);
  const scrubTargetTimeRef = useRef<number | null>(null);
  const stageWidthRef = useRef(360);
  const didMoveRef = useRef(false);
  const intentRef = useRef<DragIntent>('idle');

  // Double-tap & long-press timers
  const holdTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const centerFlashTimerRef = useRef<number | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const tapStreakRef = useRef(0);
  const rippleResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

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
      if (centerFlashTimerRef.current !== null) window.clearTimeout(centerFlashTimerRef.current);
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
    scrubStartTimeRef.current = currentTime;
    stageWidthRef.current = isRotatedLandscape ? Math.max(1, rect.height) : Math.max(1, rect.width);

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
    const rawDx = e.clientX - startXRef.current;
    const rawDy = e.clientY - startYRef.current;
    // When rotated 90deg clockwise on a portrait screen, map screen axes to rotated video axes
    const dx = isRotatedLandscape ? rawDy : rawDx;
    const dy = isRotatedLandscape ? -rawDx : rawDy;

    const now = performance.now();
    const dt = Math.max(1, now - lastTimeRef.current);
    const stepRawDx = e.clientX - lastXRef.current;
    const stepRawDy = e.clientY - lastYRef.current;
    velocityYRef.current = (isRotatedLandscape ? -stepRawDx : stepRawDy) / dt;
    velocityXRef.current = (isRotatedLandscape ? stepRawDy : stepRawDx) / dt;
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
      } else if (dy < -8 && !isFullscreenMode) {
        setIntentSynced('zoom');
      }
    }

    const currentIntent = intentRef.current;
    if (currentIntent === 'minimize') {
      setLiveZoomScale(null);
      setDragY(rubberBand(Math.max(0, dy), 230, 0.32));
    } else if (currentIntent === 'zoom') {
      setLiveZoomScale(null);
      // Gentle upward finger-following lift preview before entering landscape fullscreen
      setDragY(rubberBand(Math.min(0, dy), 110, 0.25));
    } else if (currentIntent === 'scrub') {
      // YouTube-style proportional scrubbing: dragging across the video slides along the real timeline
      const safeDur = Math.max(0, duration);
      if (safeDur > 0) {
        const spanSeconds = Math.min(safeDur, Math.max(90, Math.round(safeDur * 0.25)));
        const deltaSec = Math.round((dx / Math.max(160, stageWidthRef.current)) * spanSeconds);
        const targetSec = Math.max(0, Math.min(safeDur, Math.round(scrubStartTimeRef.current + deltaSec)));
        scrubTargetTimeRef.current = targetSec;
        setScrubSeconds(targetSec - Math.round(scrubStartTimeRef.current));
        setScrubTargetTime(targetSec);
        onScrubPreviewChange?.(targetSec);
      } else {
        const secs = Math.round(dx / 6.5);
        setScrubSeconds(secs);
        setScrubTargetTime(null);
      }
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
          setCenterFlash({ type: isPlayingRef.current ? 'pause' : 'play', key: Date.now() });
          if (centerFlashTimerRef.current !== null) window.clearTimeout(centerFlashTimerRef.current);
          centerFlashTimerRef.current = window.setTimeout(() => setCenterFlash(null), 580);
        }, 235);
      }
      return;
    }

    // 3. Commit Minimize (Swipe Down: exits landscape fullscreen if active, otherwise collapses to Liquid Glass Mini-Player)
    if (currentIntent === 'minimize') {
      const shouldCommit = dragY > 68 || velocityYRef.current > 0.48;
      setIntentSynced('idle');
      setDragY(0);
      if (shouldCommit) {
        triggerHaptic(14);
        fireSpringPulse();
        if (isFullscreenMode && onExitPureFocus) {
          onExitPureFocus();
          onGestureToast('Đã thoát toàn màn hình ngang');
        } else {
          onMiniCollapsedChange(true);
          onGestureToast('Đã thu nhỏ xuống thanh Liquid Glass • Kéo lên để mở lại');
        }
      } else {
        triggerHaptic(8);
        fireSpringPulse();
      }
      return;
    }

    // 4. Commit Swipe Up -> Expand & Rotate to Landscape Fullscreen preserving 16:9 aspect ratio (exact YouTube Mobile behavior!)
    if (currentIntent === 'zoom') {
      const shouldEnterFullscreen = dragY < -52 || velocityYRef.current < -0.42;
      setIntentSynced('idle');
      setDragY(0);
      setLiveZoomScale(null);

      if (shouldEnterFullscreen && onEnterPureFocus) {
        triggerHaptic(16);
        fireSpringPulse();
        onFitModeChange('fit');
        onEnterPureFocus();
        onGestureToast('Đã xoay ngang toàn màn hình chuẩn tỉ lệ 16:9 • Vuốt xuống để thoát');
      } else {
        triggerHaptic(8);
        fireSpringPulse();
      }
      return;
    }

    // 5. Commit YouTube-Style Horizontal Timeline Scrub Seek
    if (currentIntent === 'scrub') {
      const targetSec = scrubTargetTimeRef.current;
      if (targetSec !== null && duration > 0 && onSeekTo) {
        onSeekTo(targetSec);
        triggerHaptic(12);
      } else if (Math.abs(scrubSeconds) >= 2) {
        onSeekBy?.(scrubSeconds);
        triggerHaptic(12);
      }
      scrubTargetTimeRef.current = null;
      setScrubSeconds(0);
      setScrubTargetTime(null);
      onScrubPreviewChange?.(null);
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

  // ==================== YOUTUBE MOBILE FLOATING MINIPLAYER GESTURES ====================
  // Tap to expand back | Drag freely to snap to any 4 corners | Fast swipe off-edge to dismiss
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

    if (Math.hypot(dx, dy) > 7) {
      didMoveRef.current = true;
      if (intentRef.current === 'idle') {
        setIntentSynced('expand');
      }
      setMiniDragOffset({ x: dx, y: dy });
    }
  };

  const finishMiniGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;

    if (!didMoveRef.current) {
      // Tap on floating YouTube miniplayer -> immediately expand back to watch page
      setIntentSynced('idle');
      setMiniDragOffset(null);
      triggerHaptic(14);
      fireSpringPulse();
      onMiniCollapsedChange(false);
      return;
    }

    const rect = miniCardRef.current?.getBoundingClientRect();
    const vx = velocityXRef.current;
    const vw = miniViewport.w;
    const vh = miniViewport.h;

    // Fast horizontal fling off screen edge -> close miniplayer cleanly
    const flungOffEdge =
      onClose &&
      ((Math.abs(vx) > 0.95 && rect && (rect.left < -28 || rect.right > vw + 28)) ||
        (rect && (rect.right < 56 || rect.left > vw - 56)));

    setIntentSynced('idle');
    setMiniDragOffset(null);

    if (flungOffEdge && onClose) {
      triggerHaptic(16);
      onClose();
      return;
    }

    // Snap smoothly to nearest of the 4 screen corners (like YouTube iOS/Android floating miniplayer)
    if (rect) {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const isRight = cx >= vw / 2;
      const isBottom = cy >= vh / 2;
      const nextCorner = isBottom ? (isRight ? 'br' : 'bl') : isRight ? 'tr' : 'tl';
      setMiniCorner(nextCorner);
      triggerHaptic(8);
    }
  };

  // Live 1:1 finger-following transforms
  const minimizeProgress = intent === 'minimize' ? Math.max(0, Math.min(1.15, dragY / 220)) : 0;
  const zoomUpProgress = intent === 'zoom' ? Math.max(0, Math.min(1, -dragY / 110)) : 0;
  const expandedScale =
    intent === 'minimize'
      ? Math.max(0.62, 1 - minimizeProgress * 0.34)
      : intent === 'zoom'
        ? 1 + zoomUpProgress * 0.05
        : 1;
  const expandedTranslateY = intent === 'minimize' || intent === 'zoom' ? dragY : 0;
  const expandedRadius = intent === 'minimize' ? Math.round(minimizeProgress * 26) : 0;
  const willCommitMinimize = intent === 'minimize' && dragY > 68;
  const willCommitFullscreen = intent === 'zoom' && dragY < -52;

  const miniTranslateX = miniDragOffset ? miniDragOffset.x : 0;
  const miniTranslateY = miniDragOffset ? miniDragOffset.y : 0;
  const miniOpacity = miniDragOffset
    ? Math.max(0.5, 1 - Math.max(0, Math.abs(miniTranslateX) - 90) / 220)
    : 1;
  const miniProgressPct =
    duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  const miniCornerClass =
    miniCorner === 'br'
      ? 'right-3 lg:right-6 bottom-[calc(78px+env(safe-area-inset-bottom,0px))] lg:bottom-6'
      : miniCorner === 'bl'
        ? 'left-3 lg:left-[100px] bottom-[calc(78px+env(safe-area-inset-bottom,0px))] lg:bottom-6'
        : miniCorner === 'tr'
          ? 'right-3 lg:right-6 top-[62px] lg:top-[66px]'
          : 'left-3 lg:left-[100px] top-[62px] lg:top-[66px]';

  const isGestureActive = intent !== 'idle';
  const willCommitPinchFill =
    intent === 'pinch' && (liveZoomScale ?? 1) >= (1 + FILL_TARGET_SCALE) / 2;

  return (
    <div className={isFullscreenMode ? 'relative w-full h-full' : 'relative'}>
      {miniCollapsed && !hideCollapsedBanner && (
        <div className="mb-2 mx-4 lg:mx-0 px-4 py-3 rounded-[22px] liquid-glass-surface flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#145CF0] dark:text-[#7FD9FF]">Đang phát ở chế độ thu nhỏ</p>
            <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] truncate">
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
            className="min-h-[40px] px-4 rounded-full bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-xs font-semibold text-white whitespace-nowrap shrink-0 shadow-[0_6px_16px_rgba(22,101,248,0.38)] active:scale-95 transition-all"
          >
            Mở rộng
          </button>
        </div>
      )}

      {/* Persistent Container: Expanded Video Stage OR YouTube Mobile Floating Liquid Glass Miniplayer (never unmounts iframe!) */}
      <div
        ref={miniCardRef}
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
            ? `pointer-events-auto liquid-glass fixed ${miniCornerClass} z-[45] w-[232px] sm:w-[268px] lg:w-[312px] rounded-[20px] overflow-hidden flex flex-col touch-none cursor-grab active:cursor-grabbing ${
                springPulse ? 'animate-spring-pop' : ''
              }`
            : isFullscreenMode
              ? 'relative w-full h-full bg-black overflow-hidden flex items-center justify-center will-change-transform'
              : `relative w-full bg-black lg:rounded-2xl overflow-hidden shadow-2xl shadow-black/60 border-b lg:border border-[#2D3A54]/60 will-change-transform ${
                  springPulse ? 'animate-spring-pop' : ''
                }`
        }
        style={
          miniCollapsed
            ? {
                position: 'fixed',
                transform: `translate3d(${miniTranslateX}px, ${miniTranslateY}px, 0) scale(${miniDragOffset ? 1.03 : 1})`,
                opacity: miniOpacity,
                transition: miniDragOffset
                  ? 'none'
                  : 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 220ms ease',
              }
            : {
                transform: `translate3d(0, ${expandedTranslateY}px, 0) scale(${expandedScale})`,
                borderRadius: expandedRadius > 0 ? `${expandedRadius}px` : undefined,
                transition:
                  intent === 'minimize' || intent === 'zoom'
                    ? 'none'
                    : 'transform 480ms cubic-bezier(0.34, 1.56, 0.64, 1), border-radius 360ms ease',
              }
        }
      >
        {/* Sleek top pill handle on expanded portrait player (hidden in landscape fullscreen) */}
        {!miniCollapsed && !isFullscreenMode && (
          <div
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={finishStageGesture}
            onPointerCancel={finishStageGesture}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            role="slider"
            aria-label="Vuốt lên xoay ngang toàn màn hình, kéo xuống thu gọn trình phát"
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={fitMode === 'fill' ? 1 : 0}
            aria-valuetext={fitMode === 'fill' ? 'Phủ kín' : 'Chuẩn 16:9'}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' && onEnterPureFocus) {
                onFitModeChange('fit');
                onEnterPureFocus();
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

        {/* Video Frame Slot (full-width when expanded; aspect-preserving stage in landscape fullscreen; watchable 16:9 YouTube mobile PiP when mini) */}
        <div
          className={
            miniCollapsed
              ? 'relative w-full aspect-video bg-black overflow-hidden shrink-0'
              : isFullscreenMode
                ? 'relative w-full h-full flex items-center justify-center'
                : 'relative w-full'
          }
          onTouchStart={!miniCollapsed ? handleTouchStart : undefined}
          onTouchMove={!miniCollapsed ? handleTouchMove : undefined}
          onTouchEnd={!miniCollapsed ? handleTouchEnd : undefined}
        >
          {children({ liveZoomScale, isGestureActive })}

          {/* Mini-Player Top-Right Quick Expand & Close Glass Overlay + Bottom Live Progress Bar */}
          {miniCollapsed && (
            <>
              <div className="absolute top-1.5 right-1.5 z-30 flex items-center gap-1">
                <button
                  type="button"
                  data-mini-action="true"
                  onClick={() => {
                    triggerHaptic(12);
                    fireSpringPulse();
                    onMiniCollapsedChange(false);
                  }}
                  aria-label="Mở rộng video"
                  title="Mở rộng"
                  className="liquid-glass-hud w-7 h-7 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                {onClose && (
                  <button
                    type="button"
                    data-mini-action="true"
                    onClick={onClose}
                    aria-label="Đóng trình phát thu nhỏ"
                    title="Đóng"
                    className="liquid-glass-hud w-7 h-7 rounded-full text-white hover:text-[#FF6B7A] flex items-center justify-center active:scale-90 transition-transform"
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.3]" />
                  </button>
                )}
              </div>

              {/* YouTube Mobile Live Progress Bar along bottom edge of mini video */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[3px] bg-white/25">
                <div
                  className="h-full bg-gradient-to-r from-[#38D4FF] via-[#339BFF] to-[#1665F8] transition-[width] duration-300"
                  style={{ width: `${miniProgressPct}%` }}
                />
              </div>
            </>
          )}

          {/* Full NonePlay Gesture Surface covering 100% of the pure video frame (zero YouTube internal chrome!) */}
          {!miniCollapsed && (
            <div
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={finishStageGesture}
              onPointerCancel={finishStageGesture}
              onContextMenu={(e) => e.preventDefault()}
              aria-hidden="true"
              className="absolute inset-0 z-20 touch-none cursor-pointer android-gesture-surface"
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

          {/* 4. YouTube-Style Live Horizontal Timeline Scrubbing Overlay (iOS 26 Liquid Glass) */}
          {intent === 'scrub' && !miniCollapsed && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 px-4 pb-3.5 pt-10 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex flex-col gap-2">
              <div className="flex items-center justify-center">
                <div className="liquid-glass-hud px-3.5 py-1.5 rounded-full text-xs font-bold text-white flex items-center gap-2">
                  {scrubSeconds >= 0 ? (
                    <FastForward className="w-3.5 h-3.5 text-[#38D4FF]" />
                  ) : (
                    <Rewind className="w-3.5 h-3.5 text-[#38D4FF]" />
                  )}
                  <span className="font-mono tabular-nums text-sm">
                    {scrubTargetTime !== null
                      ? formatVideoTimestamp(scrubTargetTime)
                      : scrubSeconds >= 0
                        ? `+${scrubSeconds}s`
                        : `${scrubSeconds}s`}
                  </span>
                  {duration > 0 && (
                    <span className="font-mono tabular-nums text-white/70">
                      / {formatVideoTimestamp(duration)}
                    </span>
                  )}
                  {Math.abs(scrubSeconds) >= 1 && (
                    <span className="font-mono tabular-nums text-[#38D4FF]">
                      ({scrubSeconds > 0 ? `+${scrubSeconds}s` : `${scrubSeconds}s`})
                    </span>
                  )}
                </div>
              </div>

              {duration > 0 && scrubTargetTime !== null && (
                <div className="relative w-full h-3 flex items-center">
                  <div className="relative w-full h-[5px] rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#38D4FF] via-[#339BFF] to-[#1665F8]"
                      style={{
                        width: `${Math.max(0, Math.min(100, (scrubTargetTime / duration) * 100))}%`,
                      }}
                    />
                  </div>
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#38D4FF] shadow-[0_0_12px_rgba(56,212,255,0.85)]"
                    style={{
                      left: `${Math.max(0, Math.min(100, (scrubTargetTime / duration) * 100))}%`,
                    }}
                  />
                </div>
              )}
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

          {/* 7. Live Finger-Following Minimize / Exit Fullscreen HUD (Swipe Down) */}
          {intent === 'minimize' && !miniCollapsed && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex justify-center">
              <div
                className={`liquid-glass-hud px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  willCommitMinimize ? 'text-[#38D4FF]' : 'text-white'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>
                  {isFullscreenMode
                    ? willCommitMinimize
                      ? 'Thả tay để thoát toàn màn hình'
                      : 'Vuốt xuống để thoát toàn màn hình'
                    : willCommitMinimize
                      ? 'Thả tay để thu nhỏ Liquid Glass'
                      : 'Kéo xuống để thu nhỏ'}
                </span>
              </div>
            </div>
          )}

          {/* 8. Swipe Up -> Landscape Fullscreen HUD */}
          {intent === 'zoom' && !miniCollapsed && !isFullscreenMode && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
              <div
                className={`liquid-glass-hud px-4 py-2 rounded-2xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                  willCommitFullscreen ? 'text-[#38D4FF]' : 'text-white'
                }`}
              >
                <Maximize2 className="w-4 h-4 text-[#38D4FF]" />
                <span>
                  {willCommitFullscreen
                    ? 'Thả tay để xoay ngang toàn màn hình 16:9'
                    : 'Vuốt lên để xoay ngang toàn màn hình'}
                </span>
              </div>
            </div>
          )}

          {/* 9. 2-Finger Pinch-to-Zoom HUD */}
          {intent === 'pinch' && liveZoomScale !== null && !miniCollapsed && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
              <div className="liquid-glass-hud px-4 py-2 rounded-2xl text-xs font-semibold text-white flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-[#38D4FF]" />
                <span className="font-mono tabular-nums">{liveZoomScale.toFixed(2)}x</span>
                <span>•</span>
                <span>{willCommitPinchFill ? 'Thả để phủ kín' : 'Thu về chuẩn 16:9'}</span>
              </div>
            </div>
          )}
        </div>

        {/* ==================== YOUTUBE MOBILE LIQUID GLASS MINIPLAYER BAR ==================== */}
        {miniCollapsed && (
          <div className="relative z-10 px-2.5 py-2 flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-bold text-[#0B162C] dark:text-white truncate leading-tight">
                {video.title}
              </p>
              <p className="text-[10.5px] font-medium text-[#314466] dark:text-white/70 truncate mt-0.5">
                {video.channelName}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-mini-action="true"
                onClick={onTogglePlayPause}
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát tiếp'}
                className="liquid-glass-orb w-8 h-8 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-90 transition-transform"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current translate-x-0.5" />
                )}
              </button>
              <button
                type="button"
                data-mini-action="true"
                onClick={onNext}
                aria-label="Video tiếp theo"
                className="liquid-glass-orb w-8 h-8 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-90 transition-transform"
              >
                <SkipForward className="w-3.5 h-3.5 fill-current" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
