import React from 'react';
import {
  X,
  Gauge,
  Minus,
  Plus,
  Volume2,
  VolumeX,
  Sun,
  Sliders,
  Moon,
  Leaf,
  Maximize,
  Monitor,
  Hand,
  Info,
} from 'lucide-react';
import type { FitMode } from '../types/video';

const SPEED_ROWS = [
  [0.5, 0.75, 1.0, 1.25],
  [1.5, 2.0, 2.5, 3.0],
];

interface SpeedSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  playbackRate: number;
  effectiveRate: number;
  maxNativeRate: number;
  onPlaybackRateChange: (rate: number) => void;
  brightnessPercent: number;
  onBrightnessChange: (val: number) => void;
  volume: number;
  userMuted: boolean;
  onVolumeChange: (vol: number) => void;
  onMutedChange: (muted: boolean) => void;
  fitMode: FitMode;
  onFitModeChange: (mode: FitMode) => void;
  eqEnabled: boolean;
  sleepTimerActive: boolean;
  ecoModeEnabled: boolean;
  onOpenEq: () => void;
  onOpenSleepTimer: () => void;
  onToggleEcoMode: () => void;
}

/**
 * Mirrors PlayerQuickSettingsSheet.kt in NonePlay Android:
 * - Playback Speed Card (0.25x–3.0x drag slider + -/+ + 1.0x reset + 2 rows of presets incl. 2.5x & 3x)
 * - Screen Brightness Card
 * - Media Volume Card
 * - 4 Quick Shortcut Tiles: Fit 16:9 / Fill Screen, EQ, Sleep Timer, Eco Mode
 */
export const SpeedSettingsSheet: React.FC<SpeedSettingsSheetProps> = ({
  open,
  onClose,
  playbackRate,
  effectiveRate,
  maxNativeRate,
  onPlaybackRateChange,
  brightnessPercent,
  onBrightnessChange,
  volume,
  userMuted,
  onVolumeChange,
  onMutedChange,
  fitMode,
  onFitModeChange,
  eqEnabled,
  sleepTimerActive,
  ecoModeEnabled,
  onOpenEq,
  onOpenSleepTimer,
  onToggleEcoMode,
}) => {
  if (!open) return null;

  const sliderPercent = ((playbackRate - 0.25) / (3 - 0.25)) * 100;
  const isAboveNativeCap = playbackRate > maxNativeRate + 0.01;
  const formattedSpeed = (() => {
    const rounded = Math.round(playbackRate * 20) / 20;
    if (Math.abs(rounded - Math.round(rounded)) < 0.01) return `${Math.round(rounded)}.0x`;
    if (Math.abs(rounded * 10 - Math.round(rounded * 10)) < 0.01) return `${rounded.toFixed(1)}x`;
    return `${rounded.toFixed(2)}x`;
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh nhanh khi xem"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#FAFDFF] dark:bg-[#10131B] border-t md:border border-[#B3CFF5] dark:border-[#2D3A54] rounded-t-3xl md:rounded-3xl p-5 pb-7 shadow-2xl max-h-[88vh] overflow-y-auto space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-400/50 mx-auto md:hidden" />

        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
            Chỉnh nhanh khi xem
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chỉnh nhanh"
            className="w-10 h-10 rounded-xl bg-[#E3EEFD] dark:bg-[#171C28] text-[#0B162C] dark:text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 0. Smooth Playback Speed Card (0.25x - 3.0x + 2.5x & 3x presets) */}
        <div className="rounded-[20px] p-3.5 bg-gradient-to-br from-white to-[#E7F1FE] dark:from-[#152544]/90 dark:to-[#0E1A31]/95 border border-[#B5D2F7] dark:border-[#BCE2FF]/22 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-[9px] bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center">
                <Gauge className="w-4 h-4" />
              </div>
              <span className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                Tốc độ phát
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold tabular-nums text-[#0284C7] dark:text-[#38D4FF]">
                {formattedSpeed}
              </span>
              <button
                type="button"
                onClick={() => onPlaybackRateChange(1.0)}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#D4F1FF] dark:bg-[#0A324D] text-[#044A73] dark:text-[#B5ECFF]"
              >
                1.0x
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onPlaybackRateChange(Math.max(0.25, Math.round((playbackRate - 0.25) * 20) / 20))
              }
              aria-label="Giảm tốc độ phát"
              className="w-10 h-10 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] text-[#0B162C] dark:text-[#9EB5D6] flex items-center justify-center shrink-0"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={0.25}
              max={3.0}
              step={0.05}
              value={playbackRate}
              onChange={(e) => onPlaybackRateChange(parseFloat(e.target.value))}
              aria-label="Thanh trượt tốc độ phát từ 0.25x đến 3.0x"
              className="speed-slider flex-1"
              style={{
                background: `linear-gradient(to right, #38D4FF 0%, #1665F8 ${sliderPercent}%, rgba(148,163,184,0.25) ${sliderPercent}%, rgba(148,163,184,0.25) 100%)`,
                height: '7px',
                borderRadius: '9999px',
              }}
            />
            <button
              type="button"
              onClick={() =>
                onPlaybackRateChange(Math.min(3.0, Math.round((playbackRate + 0.25) * 20) / 20))
              }
              aria-label="Tăng tốc độ phát"
              className="w-10 h-10 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] text-[#0B162C] dark:text-[#9EB5D6] flex items-center justify-center shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            {SPEED_ROWS.map((row, idx) => (
              <div key={idx} className="grid grid-cols-4 gap-1.5">
                {row.map((preset) => {
                  const selected = Math.abs(playbackRate - preset) < 0.03;
                  const label =
                    preset === 1 ? '1x' : preset === 2 ? '2x' : preset === 3 ? '3x' : `${preset}x`;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onPlaybackRateChange(preset)}
                      className={`min-h-[36px] rounded-[10px] font-mono text-xs font-bold tabular-nums transition-all active:scale-95 ${
                        selected
                          ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                          : 'bg-[#D4E5FC]/70 dark:bg-[#202738] text-[#465A7D] dark:text-[#9EB5D6]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {isAboveNativeCap && (
            <div className="flex items-start gap-2 rounded-xl bg-[#0A324D]/35 border border-[#38D4FF]/25 p-2.5 text-[11px] text-[#044A73] dark:text-[#B5ECFF] leading-relaxed">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Đã chọn <strong className="font-mono">{formattedSpeed}</strong> (trên bản xem trước web trình phát nhúng áp dụng tối đa {effectiveRate.toFixed(1)}x; bản APK Android mở khóa đầy đủ đến 3.0x).
              </span>
            </div>
          )}
        </div>

        {/* 1. Brightness & 2. Volume */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-[20px] p-3.5 bg-gradient-to-br from-white to-[#E7F1FE] dark:from-[#152544]/90 dark:to-[#0E1A31]/95 border border-[#B5D2F7] dark:border-[#BCE2FF]/20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
                <Sun className="w-4 h-4 text-[#4F46E5] dark:text-[#8DA2FF]" />
                <span>Độ sáng màn hình</span>
              </span>
              <span className="font-mono text-xs font-bold tabular-nums text-[#4F46E5] dark:text-[#8DA2FF]">
                {brightnessPercent}%
              </span>
            </div>
            <input
              type="range"
              min={30}
              max={100}
              step={5}
              value={brightnessPercent}
              onChange={(e) => onBrightnessChange(Number(e.target.value))}
              aria-label="Độ sáng màn hình"
              className="speed-slider w-full"
              style={{
                background: `linear-gradient(to right, #8DA2FF 0%, #4F46E5 ${((brightnessPercent - 30) / 70) * 100}%, rgba(148,163,184,0.25) ${((brightnessPercent - 30) / 70) * 100}%, rgba(148,163,184,0.25) 100%)`,
                height: '7px',
                borderRadius: '9999px',
              }}
            />
          </div>

          <div className="rounded-[20px] p-3.5 bg-gradient-to-br from-white to-[#E7F1FE] dark:from-[#152544]/90 dark:to-[#0E1A31]/95 border border-[#B5D2F7] dark:border-[#BCE2FF]/20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
                {userMuted ? (
                  <VolumeX className="w-4 h-4 text-[#6980A6]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#3B95FF]" />
                )}
                <span>Âm lượng phát</span>
              </span>
              <button
                type="button"
                onClick={() => onMutedChange(!userMuted)}
                className="font-mono text-xs font-bold tabular-nums text-[#145CF0] dark:text-[#3B95FF]"
              >
                {userMuted ? 'Tắt tiếng' : `${volume}%`}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={userMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Âm lượng phát"
              className="speed-slider w-full"
              style={{
                background: `linear-gradient(to right, #339BFF 0%, #1665F8 ${userMuted ? 0 : volume}%, rgba(148,163,184,0.25) ${userMuted ? 0 : volume}%, rgba(148,163,184,0.25) 100%)`,
                height: '7px',
                borderRadius: '9999px',
              }}
            />
          </div>
        </div>

        {/* 3. 4 Quick Shortcut Tiles: Aspect Fit/Fill, EQ, Sleep Timer, Eco Mode */}
        <div className="grid grid-cols-4 gap-2">
          {[
            {
              label: fitMode === 'fill' ? 'Phủ kín' : 'Khít 16:9',
              active: fitMode === 'fill',
              icon: fitMode === 'fill' ? <Maximize className="w-4 h-4" /> : <Monitor className="w-4 h-4" />,
              onClick: () => onFitModeChange(fitMode === 'fill' ? 'fit' : 'fill'),
            },
            {
              label: 'Âm thanh',
              active: eqEnabled,
              icon: <Sliders className="w-4 h-4" />,
              onClick: () => {
                onClose();
                onOpenEq();
              },
            },
            {
              label: 'Hẹn giờ',
              active: sleepTimerActive,
              icon: <Moon className="w-4 h-4" />,
              onClick: () => {
                onClose();
                onOpenSleepTimer();
              },
            },
            {
              label: 'Tiết kiệm',
              active: ecoModeEnabled,
              icon: <Leaf className="w-4 h-4" />,
              onClick: onToggleEcoMode,
            },
          ].map((tile) => (
            <button
              key={tile.label}
              type="button"
              onClick={tile.onClick}
              className={`py-3 px-1.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 border transition-all active:scale-95 ${
                tile.active
                  ? 'bg-gradient-to-br from-[#38D4FF]/22 to-[#102243] border-[#38D4FF]/60 text-[#0284C7] dark:text-[#38D4FF]'
                  : 'bg-white dark:bg-[#171C28] border-[#B3CFF5]/60 dark:border-[#2D3A54] text-[#0B162C] dark:text-[#F2F7FF]'
              }`}
            >
              {tile.icon}
              <span className="text-[11px] font-semibold truncate max-w-full">{tile.label}</span>
            </button>
          ))}
        </div>

        {/* 4. Gesture Guide */}
        <div className="pt-2 border-t border-[#B3CFF5]/40 dark:border-[#2D3A54]/50 flex items-start gap-2 text-xs text-[#465A7D] dark:text-[#9EB5D6] leading-relaxed">
          <Hand className="w-4 h-4 text-[#0284C7] dark:text-[#38D4FF] shrink-0 mt-0.5" />
          <span>
            Vuốt lên: Phóng to / Toàn màn hình • Vuốt xuống: Thu nhỏ Liquid Glass • Nhấn giữ: Tua 2x • Chạm đúp trái/phải: ±10s • Trượt ngang: Tua nhanh • Cạnh trái/phải: Sáng & Loa
          </span>
        </div>
      </div>
    </div>
  );
};
