import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  SlidersHorizontal,
  Sliders,
  PictureInPicture2,
  Headphones,
  Video,
  Moon,
  Repeat,
  Bookmark,
  BookmarkCheck,
  Maximize2,
  Share2,
  Focus,
  Gauge,
} from 'lucide-react';

interface FloatingShortcutBubbleProps {
  expanded: boolean;
  onExpandedChange: (open: boolean) => void;
  isEqActive: boolean;
  isAudioOnly: boolean;
  playbackSpeed: number;
  isSleepTimerActive: boolean;
  isLooping: boolean;
  isSaved: boolean;
  opacityPercent: number;
  onOpenQuickSettings: () => void;
  onOpenEq: () => void;
  onEnterPip: () => void;
  onToggleAudioOnly: () => void;
  onSelectSpeed: (speed: number) => void;
  onOpenSleepTimer: () => void;
  onToggleLoop: () => void;
  onToggleSave: () => void;
  onToggleFullscreen: () => void;
  onEnterPureFocusMode: () => void;
  onShare: () => void;
}

type DockEdge = 'left' | 'right' | 'top' | 'bottom';

interface DockAnchor {
  edge: DockEdge;
  /** Normalized 0..1 position along the docked edge */
  ratio: number;
}

interface VisibleViewportRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const DOCK_STORAGE_KEY = 'noneplay_shortcut_dock_v2';
const SPEED_ROWS = [
  [0.5, 0.75, 1.0, 1.25],
  [1.5, 2.0, 2.5, 3.0],
];

const EDGE_MARGIN = 10;
const IDLE_DIM_DELAY_MS = 900;

function readVisibleViewport(): VisibleViewportRect {
  if (typeof window === 'undefined') {
    return { left: 0, top: 0, width: 390, height: 844 };
  }
  const clientW = document.documentElement.clientWidth || window.innerWidth;
  const clientH = document.documentElement.clientHeight || window.innerHeight;
  const vv = window.visualViewport;
  if (vv) {
    return {
      left: vv.offsetLeft,
      top: vv.offsetTop,
      width: Math.min(vv.width, clientW),
      height: Math.min(vv.height, clientH),
    };
  }
  return {
    left: 0,
    top: 0,
    width: clientW,
    height: clientH,
  };
}

function loadSavedDock(): DockAnchor {
  try {
    const raw = localStorage.getItem(DOCK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        (parsed.edge === 'left' ||
          parsed.edge === 'right' ||
          parsed.edge === 'top' ||
          parsed.edge === 'bottom') &&
        typeof parsed.ratio === 'number'
      ) {
        return {
          edge: parsed.edge,
          ratio: Math.max(0, Math.min(1, parsed.ratio)),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { edge: 'right', ratio: 0.88 };
}

function getSafeBounds(vp: VisibleViewportRect, orbSize: number) {
  const topSafe = vp.height < 420 ? 10 : 58;
  const bottomSafe = vp.width < 1024 ? (vp.height < 420 ? 10 : 80) : 16;

  const minX = vp.left + EDGE_MARGIN;
  const maxX = Math.max(minX, vp.left + vp.width - orbSize - EDGE_MARGIN);
  const minY = vp.top + topSafe;
  const maxY = Math.max(minY, vp.top + vp.height - orbSize - bottomSafe);

  return { minX, maxX, minY, maxY };
}

function computeAnchoredXY(anchor: DockAnchor, vp: VisibleViewportRect, orbSize: number) {
  const { minX, maxX, minY, maxY } = getSafeBounds(vp, orbSize);

  switch (anchor.edge) {
    case 'left':
      return { x: minX, y: minY + anchor.ratio * (maxY - minY) };
    case 'right':
      return { x: maxX, y: minY + anchor.ratio * (maxY - minY) };
    case 'top':
      return { x: minX + anchor.ratio * (maxX - minX), y: minY };
    case 'bottom':
      return { x: minX + anchor.ratio * (maxX - minX), y: maxY };
  }
}

function snapPointToPerimeterEdge(
  centerX: number,
  centerY: number,
  vp: VisibleViewportRect,
  orbSize: number
): DockAnchor {
  const { minX, maxX, minY, maxY } = getSafeBounds(vp, orbSize);

  const clampedLeft = Math.max(minX, Math.min(maxX, centerX - orbSize / 2));
  const clampedTop = Math.max(minY, Math.min(maxY, centerY - orbSize / 2));

  const distLeft = Math.abs(clampedLeft - minX);
  const distRight = Math.abs(maxX - clampedLeft);
  const distTop = Math.abs(clampedTop - minY);
  const distBottom = Math.abs(maxY - clampedTop);

  // Like iPhone AssistiveTouch: naturally prefers left/right edges unless dropped near top/bottom edge
  const candidates: Array<{ edge: DockEdge; score: number }> = [
    { edge: 'left', score: distLeft },
    { edge: 'right', score: distRight },
    { edge: 'top', score: distTop * 1.18 },
    { edge: 'bottom', score: distBottom * 1.18 },
  ];
  candidates.sort((a, b) => a.score - b.score);
  const bestEdge = candidates[0].edge;

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const ratio =
    bestEdge === 'left' || bestEdge === 'right'
      ? Math.max(0, Math.min(1, (clampedTop - minY) / spanY))
      : Math.max(0, Math.min(1, (clampedLeft - minX) / spanX));

  return { edge: bestEdge, ratio };
}

/**
 * Authentic iPhone AssistiveTouch (iOS 26 Liquid Glass edition):
 * - Signature squircle translucent housing with concentric luminous AssistiveTouch rings.
 * - Auto-dims to idle opacity after 2.4s of inactivity, instantly wakes to 100% on touch/drag.
 * - Freely draggable 1:1, silently glides to dock against the nearest screen perimeter edge
 *   with zero visual clutter lines and zero overshoot.
 * - When tapped, morphs seamlessly into the centered AssistiveTouch Liquid Glass menu
 *   (button hides while menu is open and returns smoothly to its docked edge upon closing).
 */
export const FloatingShortcutBubble: React.FC<FloatingShortcutBubbleProps> = ({
  expanded,
  onExpandedChange,
  isEqActive,
  isAudioOnly,
  playbackSpeed,
  isSleepTimerActive,
  isLooping,
  isSaved,
  opacityPercent,
  onOpenQuickSettings,
  onOpenEq,
  onEnterPip,
  onToggleAudioOnly,
  onSelectSpeed,
  onOpenSleepTimer,
  onToggleLoop,
  onToggleSave,
  onToggleFullscreen,
  onEnterPureFocusMode,
  onShare,
}) => {
  const [anchor, setAnchor] = useState<DockAnchor>(loadSavedDock);
  const [viewport, setViewport] = useState<VisibleViewportRect>(readVisibleViewport);
  const [dragging, setDragging] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isAwake, setIsAwake] = useState(true);

  const startRef = useRef<{ x: number; y: number; moved: boolean }>({ x: 0, y: 0, moved: false });
  const rafRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const wakeUpAssistiveTouch = useCallback(() => {
    setIsAwake(true);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setIsAwake(false);
    }, IDLE_DIM_DELAY_MS);
  }, []);

  // Auto-dim after initial mount or when menu closes (authentic iPhone AssistiveTouch idle behavior)
  useEffect(() => {
    if (!expanded && !dragging) {
      wakeUpAssistiveTouch();
    } else {
      setIsAwake(true);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    }
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [expanded, dragging, wakeUpAssistiveTouch]);

  // Continuously track the live visible display viewport
  useEffect(() => {
    const syncViewport = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const next = readVisibleViewport();
        setViewport((prev) =>
          Math.abs(prev.left - next.left) < 0.5 &&
          Math.abs(prev.top - next.top) < 0.5 &&
          Math.abs(prev.width - next.width) < 0.5 &&
          Math.abs(prev.height - next.height) < 0.5
            ? prev
            : next
        );
      });
    };

    syncViewport();

    window.addEventListener('resize', syncViewport, { passive: true });
    window.addEventListener('orientationchange', syncViewport, { passive: true });
    window.addEventListener('scroll', syncViewport, { passive: true });

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', syncViewport);
      vv.addEventListener('scroll', syncViewport);
    }

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncViewport);
      resizeObserver.observe(document.documentElement);
    }

    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.removeEventListener('scroll', syncViewport);
      if (vv) {
        vv.removeEventListener('resize', syncViewport);
        vv.removeEventListener('scroll', syncViewport);
      }
      resizeObserver?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onExpandedChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded, onExpandedChange]);

  const persistAnchor = useCallback((next: DockAnchor) => {
    setAnchor(next);
    try {
      localStorage.setItem(DOCK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const orbSize = viewport.width >= 640 ? 56 : 52;
  const safeBounds = getSafeBounds(viewport, orbSize);
  const restingXY = computeAnchoredXY(anchor, viewport, orbSize);

  const activeFeatureCount = [
    isEqActive,
    isAudioOnly,
    Math.abs(playbackSpeed - 1.0) > 0.02,
    isSleepTimerActive,
    isLooping,
    isSaved,
  ].filter(Boolean).length;

  const formattedSpeed = (() => {
    const r = Math.round(Math.min(3, Math.max(0.25, playbackSpeed)) * 20) / 20;
    return Math.abs(r - Math.round(r)) < 0.01 ? `${Math.round(r)}x` : `${r}x`;
  })();

  const sliderPct = ((Math.min(3, Math.max(0.25, playbackSpeed)) - 0.25) / (3 - 0.25)) * 100;
  // iPhone AssistiveTouch idle opacity (respects user's slider setting, wakes to 1.0 on interaction)
  const idleTargetOpacity = Math.max(0.28, Math.min(0.85, opacityPercent / 100));
  const currentOpacity = dragging || isAwake ? 1 : idleTargetOpacity;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { x: e.clientX, y: e.clientY, moved: false };
    setDragging(true);
    setIsAwake(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    const dx = Math.abs(e.clientX - startRef.current.x);
    const dy = Math.abs(e.clientY - startRef.current.y);
    if (dx > 6 || dy > 6) {
      startRef.current.moved = true;
      const clampedX = Math.max(
        safeBounds.minX,
        Math.min(safeBounds.maxX, e.clientX - orbSize / 2)
      );
      const clampedY = Math.max(
        safeBounds.minY,
        Math.min(safeBounds.maxY, e.clientY - orbSize / 2)
      );
      setDragPos({ x: clampedX, y: clampedY });
    }
  };

  const finishDrag = (clientX: number, clientY: number) => {
    if (!dragging) return;
    setDragging(false);
    if (startRef.current.moved) {
      const snapped = snapPointToPerimeterEdge(clientX, clientY, viewport, orbSize);
      persistAnchor(snapped);
      setDragPos(null);
      wakeUpAssistiveTouch();
    } else {
      setDragPos(null);
      onExpandedChange(!expanded);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    finishDrag(e.clientX, e.clientY);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    finishDrag(e.clientX, e.clientY);
  };

  const tileBtn = (
    label: string,
    icon: React.ReactNode,
    highlighted: boolean,
    onClick: () => void
  ) => (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[62px] px-1.5 py-2 rounded-[20px] flex flex-col items-center justify-center gap-1.5 text-center transition-all duration-200 active:scale-95 ${
        highlighted
          ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white border border-white/65 shadow-[0_6px_18px_rgba(22,101,248,0.42)]'
          : 'liquid-glass-orb text-[#0B162C] dark:text-white hover:brightness-110'
      }`}
    >
      <span className={highlighted ? 'text-white' : 'text-[#145CF0] dark:text-[#38D4FF]'}>
        {icon}
      </span>
      <span className="text-[11px] font-semibold leading-tight truncate max-w-full">{label}</span>
    </button>
  );

  const currentX = dragPos ? dragPos.x : restingXY.x;
  const currentY = dragPos ? dragPos.y : restingXY.y;

  const content = (
    <>
      {/* iPhone AssistiveTouch Symmetrically Centered Squircle Liquid Glass Menu */}
      {expanded && (
        <div
          className="fixed z-[65] flex items-center justify-center p-4 sm:p-5 bg-black/32 backdrop-blur-[5px]"
          style={{
            position: 'fixed',
            left: `${viewport.left}px`,
            top: `${viewport.top}px`,
            width: `${viewport.width}px`,
            height: `${viewport.height}px`,
          }}
          onClick={() => onExpandedChange(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Phím tắt trợ năng NonePlay"
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-sheet w-full max-w-[336px] max-h-full overflow-y-auto no-scrollbar rounded-[32px] p-4 animate-center-spring"
          >
            {/* Header */}
            <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
              <div className="min-w-0">
                <p className="font-display text-[15px] font-bold text-[#0B162C] dark:text-white leading-tight">
                  Phím tắt trợ năng
                </p>
                <p className="text-[11px] text-[#3B5075] dark:text-white/68 truncate mt-0.5">
                  Chạm ra ngoài để thu về rìa màn hình
                </p>
              </div>
              <button
                type="button"
                onClick={() => onExpandedChange(false)}
                aria-label="Đóng phím tắt trợ năng"
                className="liquid-glass-orb w-8 h-8 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center shrink-0 active:scale-90 transition-transform"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3x3 Symmetric AssistiveTouch Shortcut Pad */}
            <div className="grid grid-cols-3 gap-2 mb-3">
              {tileBtn('Sáng & Loa', <SlidersHorizontal className="w-4 h-4" />, false, () => {
                onExpandedChange(false);
                onOpenQuickSettings();
              })}
              {tileBtn('Âm thanh', <Sliders className="w-4 h-4" />, isEqActive, () => {
                onExpandedChange(false);
                onOpenEq();
              })}
              {tileBtn('Thu nhỏ', <PictureInPicture2 className="w-4 h-4" />, false, () => {
                onExpandedChange(false);
                onEnterPip();
              })}
              {tileBtn(
                isAudioOnly ? 'Hiện video' : 'Nghe nhạc',
                isAudioOnly ? <Video className="w-4 h-4" /> : <Headphones className="w-4 h-4" />,
                isAudioOnly,
                onToggleAudioOnly
              )}
              {tileBtn('Hẹn giờ', <Moon className="w-4 h-4" />, isSleepTimerActive, () => {
                onExpandedChange(false);
                onOpenSleepTimer();
              })}
              {tileBtn(
                isLooping ? 'Đang lặp' : 'Lặp lại',
                <Repeat className="w-4 h-4" />,
                isLooping,
                onToggleLoop
              )}
              {tileBtn(
                isSaved ? 'Đã lưu' : 'Xem sau',
                isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />,
                isSaved,
                onToggleSave
              )}
              {tileBtn('Toàn màn hình', <Maximize2 className="w-4 h-4" />, false, () => {
                onExpandedChange(false);
                onToggleFullscreen();
              })}
              {tileBtn('Chia sẻ', <Share2 className="w-4 h-4" />, false, () => {
                onExpandedChange(false);
                onShare();
              })}
            </div>

            {/* 1-Tap Absolute Focus Fullscreen CTA */}
            <button
              type="button"
              onClick={() => {
                onExpandedChange(false);
                onEnterPureFocusMode();
              }}
              className="w-full mb-3 px-3.5 py-2.5 rounded-[20px] bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] border border-white/60 text-left flex items-center gap-2.5 active:scale-[0.98] transition-transform shadow-[0_8px_22px_rgba(22,101,248,0.38)]"
            >
              <Focus className="w-5 h-5 text-white shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white leading-tight">Tập trung tuyệt đối</p>
                <p className="text-[11px] text-white/85 truncate">
                  Chỉ hiện video toàn màn hình, ẩn nút phụ và gợi ý
                </p>
              </div>
            </button>

            {/* Instant 1-tap Speed Selector Bar (0.25x..3x) + Smooth Drag Slider */}
            <div className="liquid-glass-surface rounded-[20px] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#145CF0] dark:text-[#38D4FF]" />
                  <span>Tốc độ • {formattedSpeed}</span>
                </span>
                {Math.abs(playbackSpeed - 1.0) > 0.02 && (
                  <button
                    type="button"
                    onClick={() => onSelectSpeed(1.0)}
                    className="liquid-glass-orb px-2.5 py-0.5 rounded-full text-[11px] font-bold text-[#145CF0] dark:text-[#38D4FF]"
                  >
                    1x
                  </button>
                )}
              </div>

              <input
                type="range"
                min={0.25}
                max={3.0}
                step={0.05}
                value={Math.min(3, Math.max(0.25, playbackSpeed))}
                onChange={(e) => onSelectSpeed(parseFloat(e.target.value))}
                aria-label="Thanh trượt tốc độ phát từ 0.25x đến 3.0x"
                className="speed-slider w-full"
                style={{
                  background: `linear-gradient(to right, #38D4FF 0%, #1665F8 ${sliderPct}%, rgba(148,163,184,0.28) ${sliderPct}%, rgba(148,163,184,0.28) 100%)`,
                  height: '6px',
                  borderRadius: '9999px',
                }}
              />

              <div className="space-y-1.5">
                {SPEED_ROWS.map((row, rowIdx) => (
                  <div key={rowIdx} className="grid grid-cols-4 gap-1.5">
                    {row.map((spd) => {
                      const selected = Math.abs(spd - playbackSpeed) < 0.03;
                      const label =
                        spd === 1 ? '1x' : spd === 2 ? '2x' : spd === 3 ? '3x' : `${spd}x`;
                      return (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => onSelectSpeed(spd)}
                          className={`min-h-[32px] rounded-full font-mono text-xs font-bold tabular-nums transition-all active:scale-95 ${
                            selected
                              ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white border border-white/55 shadow-sm'
                              : 'liquid-glass-orb text-[#33486B] dark:text-white/80 hover:brightness-110'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Authentic iPhone AssistiveTouch Squircle Floating Button (hides cleanly when morphed into center menu) */}
      {!expanded && (
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onMouseEnter={wakeUpAssistiveTouch}
          aria-label="Mở phím tắt trợ năng"
          title="Phím tắt trợ năng • Chạm để mở, kéo để di chuyển dọc rìa màn hình"
          className={`liquid-glass-bubble fixed top-0 left-0 z-[60] rounded-[16px] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
            dragging
              ? 'shadow-[0_14px_34px_rgba(0,0,0,0.45)]'
              : 'transition-[transform,opacity] duration-300 ease-out'
          }`}
          style={{
            position: 'fixed',
            width: `${orbSize}px`,
            height: `${orbSize}px`,
            transform: `translate3d(${currentX}px, ${currentY}px, 0) scale(${dragging ? 1.06 : 1})`,
            opacity: currentOpacity,
          }}
        >
          {/* Iconic iPhone AssistiveTouch 3-Layer Concentric Luminous Rings */}
          <span
            aria-hidden="true"
            className="relative w-[34px] h-[34px] rounded-full bg-white/18 dark:bg-white/16 border border-white/35 flex items-center justify-center shadow-inner"
          >
            <span className="w-[24px] h-[24px] rounded-full bg-white/32 dark:bg-white/28 border border-white/45 flex items-center justify-center">
              <span
                className={`w-[14px] h-[14px] rounded-full shadow-[0_0_8px_rgba(255,255,255,0.85)] transition-colors ${
                  activeFeatureCount > 0
                    ? 'bg-gradient-to-br from-white via-[#D8F5FF] to-[#7CD8FF]'
                    : 'bg-white/95'
                }`}
              />
            </span>
          </span>

          {/* Tiny active-feature count dot only when custom features are enabled */}
          {activeFeatureCount > 0 && (
            <span className="absolute -top-1 -right-1 w-[18px] h-[18px] rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] border-[1.5px] border-white/90 text-white text-[9.5px] font-extrabold flex items-center justify-center tabular-nums shadow-sm">
              {activeFeatureCount}
            </span>
          )}
        </button>
      )}
    </>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
