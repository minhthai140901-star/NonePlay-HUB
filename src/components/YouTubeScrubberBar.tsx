import React, { useRef, useState, useCallback } from 'react';

export function formatVideoTimestamp(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const sec = Math.floor(totalSeconds);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface YouTubeScrubberBarProps {
  currentTime: number;
  duration: number;
  previewTime?: number | null;
  onSeekTo: (seconds: number) => void;
  onScrubStateChange?: (scrubbing: boolean, previewSec: number | null) => void;
  variant?: 'default' | 'overlay';
}

/**
 * Tactile YouTube-style timeline scrubber bar with iOS 26 Liquid Glass floating timestamp bubble.
 * Supports smooth 1:1 pointer drag, instant tap-to-seek, keyboard arrow seeking,
 * and live synchronization when scrubbing directly on the video surface.
 */
export const YouTubeScrubberBar: React.FC<YouTubeScrubberBarProps> = ({
  currentTime,
  duration,
  previewTime = null,
  onSeekTo,
  onScrubStateChange,
  variant = 'default',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);

  const safeDuration = Math.max(0, duration);
  const activeTime =
    dragTime !== null
      ? dragTime
      : previewTime !== null
        ? previewTime
        : currentTime;
  const isActivelyScrubbing = isDragging || previewTime !== null;
  const progressPercent =
    safeDuration > 0 ? Math.max(0, Math.min(100, (activeTime / safeDuration) * 100)) : 0;

  const computeTimeFromClientX = useCallback(
    (clientX: number): number => {
      const track = trackRef.current;
      if (!track || safeDuration <= 0) return 0;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Math.round(ratio * safeDuration);
    },
    [safeDuration]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (safeDuration <= 0) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic pointer
    }
    const nextSec = computeTimeFromClientX(e.clientX);
    setIsDragging(true);
    setDragTime(nextSec);
    onScrubStateChange?.(true, nextSec);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (safeDuration <= 0) return;
    const track = trackRef.current;
    if (track) {
      const rect = track.getBoundingClientRect();
      if (rect.width > 0) {
        const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        setHoverPercent(pct);
      }
    }
    if (!isDragging) return;
    e.stopPropagation();
    const nextSec = computeTimeFromClientX(e.clientX);
    setDragTime(nextSec);
    onScrubStateChange?.(true, nextSec);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const targetSec = dragTime ?? computeTimeFromClientX(e.clientX);
    setIsDragging(false);
    setDragTime(null);
    onScrubStateChange?.(false, null);
    onSeekTo(targetSec);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (safeDuration <= 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSeekTo(Math.min(safeDuration, currentTime + 5));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSeekTo(Math.max(0, currentTime - 5));
    }
  };

  const hoverTime =
    hoverPercent !== null && safeDuration > 0
      ? Math.round((hoverPercent / 100) * safeDuration)
      : null;
  const bubblePercent = isActivelyScrubbing
    ? progressPercent
    : hoverPercent !== null
      ? hoverPercent
      : null;
  const bubbleTime = isActivelyScrubbing ? activeTime : hoverTime;
  const deltaFromCurrent =
    isActivelyScrubbing && safeDuration > 0 ? Math.round(activeTime - currentTime) : 0;

  return (
    <div className="w-full select-none">
      {/* Interactive YouTube-style Track with Large Invisible Touch Area */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Thanh thời gian video"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(activeTime)}
        aria-valuetext={`${formatVideoTimestamp(activeTime)} trên ${formatVideoTimestamp(safeDuration)}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={() => {
          if (!isDragging) setHoverPercent(null);
        }}
        onKeyDown={handleKeyDown}
        className="group relative w-full h-7 flex items-center cursor-pointer touch-none focus-visible:outline-none"
      >
        {/* Floating iOS 26 Liquid Glass Timestamp Preview Bubble */}
        {bubblePercent !== null && bubbleTime !== null && (
          <div
            className="pointer-events-none absolute -top-9 z-30 -translate-x-1/2"
            style={{
              left: `${Math.max(10, Math.min(90, bubblePercent))}%`,
            }}
          >
            <div className="liquid-glass-hud px-2.5 py-1 rounded-full flex items-center gap-1.5 text-[11px] font-mono font-bold tabular-nums text-white whitespace-nowrap shadow-lg">
              <span>{formatVideoTimestamp(bubbleTime)}</span>
              {isActivelyScrubbing && Math.abs(deltaFromCurrent) >= 1 && (
                <span className="text-[#38D4FF]">
                  {deltaFromCurrent > 0 ? `+${deltaFromCurrent}s` : `${deltaFromCurrent}s`}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Track Rail */}
        <div
          className={`relative w-full rounded-full overflow-hidden transition-[height] duration-150 ${
            isActivelyScrubbing
              ? 'h-[6px]'
              : 'h-[3.5px] group-hover:h-[5px]'
          } ${
            variant === 'overlay'
              ? 'bg-white/28'
              : 'bg-[#C4DAFA]/75 dark:bg-white/18'
          }`}
        >
          {/* Hover Preview Ghost Fill */}
          {hoverPercent !== null && !isActivelyScrubbing && (
            <div
              className="absolute inset-y-0 left-0 bg-white/35 dark:bg-white/25 rounded-full"
              style={{ width: `${hoverPercent}%` }}
            />
          )}

          {/* Active Progress Fill (Cobalt-to-Cyan Liquid Glow) */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#38D4FF] via-[#339BFF] to-[#1665F8]"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Scrubber Thumb Dot */}
        <div
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white border-2 border-[#1665F8] dark:border-[#38D4FF] shadow-[0_0_12px_rgba(56,212,255,0.75)] transition-transform duration-150 ${
            isActivelyScrubbing
              ? 'w-4 h-4 scale-110'
              : 'w-3 h-3 scale-90 group-hover:scale-110'
          }`}
          style={{ left: `${progressPercent}%` }}
        />
      </div>

      {/* Crisp Timestamp Row */}
      <div className="flex items-center justify-between -mt-1 text-[11px] font-mono font-semibold tabular-nums">
        <span
          className={
            variant === 'overlay'
              ? 'text-white/95 drop-shadow'
              : isActivelyScrubbing
                ? 'text-[#145CF0] dark:text-[#38D4FF]'
                : 'text-[#465A7D] dark:text-[#9EB5D6]'
          }
        >
          {formatVideoTimestamp(activeTime)}
        </span>
        <span
          className={
            variant === 'overlay'
              ? 'text-white/75 drop-shadow'
              : 'text-[#465A7D] dark:text-[#9EB5D6]'
          }
        >
          {safeDuration > 0 ? formatVideoTimestamp(safeDuration) : '--:--'}
        </span>
      </div>
    </div>
  );
};
