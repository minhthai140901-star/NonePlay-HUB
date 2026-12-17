import React, { useState, useRef } from 'react';
import {
  LayoutGrid,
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

const SPEED_ROWS = [
  [0.5, 0.75, 1.0, 1.25],
  [1.5, 2.0, 2.5, 3.0],
];

/**
 * Draggable one-handed 3D Cobalt Shortcut Bubble Orb mirroring FloatingPlayerShortcutBubble.kt
 * Snaps magnetically to left/right edge and opens the 3x3 shortcut pad, Pure Focus Mode CTA,
 * and smooth 0.25x–3.0x speed drag slider + 2 rows of presets (including 2.5x & 3x).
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
  const [dockedRight, setDockedRight] = useState(true);
  const [bottomPx, setBottomPx] = useState(86);
  const [dragging, setDragging] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

  const startRef = useRef<{ x: number; y: number; moved: boolean }>({ x: 0, y: 0, moved: false });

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
  const idleAlpha = expanded || dragging ? 1 : Math.max(0.15, opacityPercent / 100);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { x: e.clientX, y: e.clientY, moved: false };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    const dx = Math.abs(e.clientX - startRef.current.x);
    const dy = Math.abs(e.clientY - startRef.current.y);
    if (dx > 6 || dy > 6) {
      startRef.current.moved = true;
      setDragPos({ x: e.clientX - 28, y: e.clientY - 28 });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    setDragging(false);
    if (startRef.current.moved) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setDockedRight(e.clientX >= vw / 2);
      const nextBottom = Math.max(76, Math.min(vh - 96, vh - e.clientY - 28));
      setBottomPx(nextBottom);
      setDragPos(null);
    } else {
      setDragPos(null);
      onExpandedChange(!expanded);
    }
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
      className={`min-h-[58px] px-1.5 py-2 rounded-[16px] flex flex-col items-center justify-center gap-1 text-center transition-all duration-200 active:scale-95 ${
        highlighted
          ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white border border-white/65 shadow-md'
          : 'liquid-glass-orb text-[#0B162C] dark:text-white hover:brightness-110'
      }`}
    >
      <span className={highlighted ? 'text-white' : 'text-[#145CF0] dark:text-[#38D4FF]'}>
        {icon}
      </span>
      <span className="text-[11px] font-semibold leading-tight truncate max-w-full">{label}</span>
    </button>
  );

  return (
    <>
      {/* Tap-outside scrim */}
      {expanded && (
        <div
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
          onClick={() => onExpandedChange(false)}
          aria-hidden="true"
        />
      )}

      {/* Expanded 3x3 Liquid Glass Shortcut Pad + Pure Focus CTA + Speed Slider */}
      {expanded && (
        <div
          role="dialog"
          aria-label="Phím tắt nhanh NonePlay"
          className={`liquid-glass fixed z-50 w-[min(316px,calc(100vw-24px))] max-h-[calc(100dvh-148px)] overflow-y-auto rounded-[24px] sm:rounded-[26px] p-3 animate-spring-pop ${
            dockedRight ? 'right-3 sm:right-3.5' : 'left-3 sm:left-3.5'
          }`}
          style={{ bottom: `calc(${Math.max(76, Math.min(bottomPx + 62, window.innerHeight - 360))}px + env(safe-area-inset-bottom, 0px))` }}
        >
          {/* Header */}
          <div className="relative z-10 flex items-center justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#0B162C] dark:text-white">
                Phím tắt nhanh
              </p>
              <p className="text-[11px] text-[#314466] dark:text-white/70 truncate">
                Kéo bong bóng kính sang trái hoặc phải
              </p>
            </div>
            <button
              type="button"
              onClick={() => onExpandedChange(false)}
              aria-label="Đóng phím tắt nhanh"
              className="liquid-glass-orb w-8 h-8 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-90 transition-transform"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3x3 Shortcut Grid matching FloatingPlayerShortcutBubble.kt */}
          <div className="grid grid-cols-3 gap-2 mb-2.5">
            {tileBtn('Sáng & Loa', <SlidersHorizontal className="w-4 h-4" />, false, () => {
              onExpandedChange(false);
              onOpenQuickSettings();
            })}
            {tileBtn('Âm thanh', <Sliders className="w-4 h-4" />, isEqActive, () => {
              onExpandedChange(false);
              onOpenEq();
            })}
            {tileBtn('Cửa sổ nổi', <PictureInPicture2 className="w-4 h-4" />, false, () => {
              onExpandedChange(false);
              onEnterPip();
            })}
            {tileBtn(
              isAudioOnly ? 'Hiện video' : 'Chỉ nghe nhạc',
              isAudioOnly ? <Video className="w-4 h-4" /> : <Headphones className="w-4 h-4" />,
              isAudioOnly,
              onToggleAudioOnly
            )}
            {tileBtn('Hẹn giờ', <Moon className="w-4 h-4" />, isSleepTimerActive, () => {
              onExpandedChange(false);
              onOpenSleepTimer();
            })}
            {tileBtn(isLooping ? 'Đang lặp' : 'Lặp lại', <Repeat className="w-4 h-4" />, isLooping, onToggleLoop)}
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
            className="w-full mb-2.5 px-3 py-2.5 rounded-[15px] bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] border border-white/60 text-left flex items-center gap-2.5 active:scale-[0.98] transition-transform shadow-md"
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
          <div className="rounded-[14px] p-2.5 bg-[#E3EEFD]/75 dark:bg-[#171C28]/90 border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#145CF0] dark:text-[#3B95FF]" />
                <span>Tốc độ • {formattedSpeed}</span>
              </span>
              {Math.abs(playbackSpeed - 1.0) > 0.02 && (
                <button
                  type="button"
                  onClick={() => onSelectSpeed(1.0)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-bold text-[#145CF0] dark:text-[#3B95FF] hover:bg-white/10"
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
                background: `linear-gradient(to right, #339BFF 0%, #1665F8 ${sliderPct}%, rgba(148,163,184,0.28) ${sliderPct}%, rgba(148,163,184,0.28) 100%)`,
                height: '6px',
                borderRadius: '9999px',
              }}
            />

            <div className="space-y-1.5">
              {SPEED_ROWS.map((row, rowIdx) => (
                <div key={rowIdx} className="grid grid-cols-4 gap-1">
                  {row.map((spd) => {
                    const selected = Math.abs(spd - playbackSpeed) < 0.03;
                    const label =
                      spd === 1 ? '1x' : spd === 2 ? '2x' : spd === 3 ? '3x' : `${spd}x`;
                    return (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onSelectSpeed(spd)}
                        className={`min-h-[32px] rounded-[10px] font-mono text-xs font-bold tabular-nums transition-all active:scale-95 ${
                          selected
                            ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white shadow-sm'
                            : 'text-[#465A7D] dark:text-[#9EB5D6] hover:bg-white/10'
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
      )}

      {/* Draggable Floating iOS 26 Liquid Glass Shortcut Bubble Orb */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label={expanded ? 'Đóng phím tắt nhanh' : 'Mở phím tắt nhanh'}
        className="liquid-glass-bubble fixed z-50 w-12 h-12 sm:w-14 sm:h-14 rounded-full text-[#145CF0] dark:text-white flex items-center justify-center touch-none cursor-grab active:cursor-grabbing transition-[opacity,transform] duration-200 ease-spring-bounce hover:scale-105 active:scale-92"
        style={
          dragPos
            ? { left: `${dragPos.x}px`, top: `${dragPos.y}px`, opacity: 1 }
            : {
                [dockedRight ? 'right' : 'left']: '12px',
                bottom: `calc(${bottomPx}px + env(safe-area-inset-bottom, 0px))`,
                opacity: idleAlpha,
              }
        }
      >
        {expanded ? <X className="w-6 h-6 stroke-[2.2]" /> : <LayoutGrid className="w-6 h-6 stroke-[2.1]" />}
        {!expanded && activeFeatureCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] border-[1.5px] border-white/85 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums shadow-sm">
            {activeFeatureCount}
          </span>
        )}
      </button>
    </>
  );
};
