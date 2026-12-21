import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sliders,
  Moon,
  Plus,
  RotateCcw,
  Link2,
  ClipboardPaste,
  Play,
  Minimize2,
  Maximize,
  Monitor,
  Share2,
  Copy,
  Check,
  Clock,
  Send,
} from 'lucide-react';
import type { EqSettings, FitMode, VideoItem } from '../types/video';
import { formatVideoTimestamp } from './YouTubeScrubberBar';
import {
  computeCountdownSeconds,
  computeSecondsUntilClockTime,
  formatShutoffClockTime,
  formatSleepCountdown,
  formatVietnameseDuration,
  getDefaultClockTime,
} from '../utils/sleepTimer';

const EQ_PRESETS: { id: EqSettings['preset']; label: string; bands: [number, number, number, number, number]; bass: number }[] = [
  { id: 'flat', label: 'Cân bằng', bands: [0, 0, 0, 0, 0], bass: 15 },
  { id: 'bass', label: 'Âm trầm mạnh', bands: [8, 5, 0, 2, 3], bass: 75 },
  { id: 'vocal', label: 'Giọng hát', bands: [-2, 1, 6, 4, 1], bass: 20 },
  { id: 'pop', label: 'Nhạc trẻ', bands: [3, 2, 1, 3, 4], bass: 45 },
  { id: 'rock', label: 'Sôi động', bands: [6, 3, -1, 4, 6], bass: 60 },
  { id: 'cinema', label: 'Rạp phim', bands: [7, 4, 3, 2, 5], bass: 70 },
];

const BAND_LABELS = ['Siêu trầm', 'Âm trầm', 'Giọng hát', 'Âm sáng', 'Âm cao'];

interface AudioEqualizerSheetProps {
  open: boolean;
  eq: EqSettings;
  onChange: (next: EqSettings) => void;
  onClose: () => void;
}

export const AudioEqualizerSheet: React.FC<AudioEqualizerSheetProps> = ({
  open,
  eq,
  onChange,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh âm thanh NonePlay"
      onClick={onClose}
    >
      <div
        className="liquid-glass-sheet w-full max-w-lg rounded-t-3xl md:rounded-3xl p-5 pb-7 max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-white/40 mx-auto mb-4 md:hidden" />

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center shadow-md">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                Chỉnh âm thanh
              </h2>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                Tăng âm trầm, làm rõ giọng hát và độ lớn âm thanh
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chỉnh âm thanh"
            className="liquid-glass-orb w-10 h-10 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Enable Switch */}
        <div className="liquid-glass-surface flex items-center justify-between p-3.5 rounded-2xl mb-4">
          <span className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
            Bật chỉnh âm thanh
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={eq.enabled}
            onClick={() => onChange({ ...eq, enabled: !eq.enabled })}
            className={`relative w-12 h-7 rounded-full transition-colors ${
              eq.enabled ? 'bg-[#1665F8]' : 'bg-slate-400/40 dark:bg-white/15'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                eq.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Presets */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {EQ_PRESETS.map((p) => {
            const active = eq.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onChange({ ...eq, enabled: true, preset: p.id, bands: p.bands, bassBoost: p.bass })
                }
                className={`min-h-[42px] px-2 rounded-2xl text-xs font-semibold transition-all active:scale-95 ${
                  active
                    ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-md border border-white/40'
                    : 'liquid-glass-orb text-[#0B162C] dark:text-[#DCEBFF]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* 5 Bands */}
        <div className="liquid-glass-surface p-4 rounded-2xl space-y-3 mb-4">
          {eq.bands.map((val, idx) => (
            <div key={BAND_LABELS[idx]} className="flex items-center gap-3">
              <span className="w-20 text-xs font-medium text-[#465A7D] dark:text-[#9EB5D6] shrink-0">
                {BAND_LABELS[idx]}
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={val}
                onChange={(e) => {
                  const nextBands = [...eq.bands] as [number, number, number, number, number];
                  nextBands[idx] = Number(e.target.value);
                  onChange({ ...eq, enabled: true, preset: 'custom', bands: nextBands });
                }}
                className="speed-slider flex-1"
                style={{
                  background: `linear-gradient(to right, #339BFF 0%, #1665F8 ${((val + 12) / 24) * 100}%, rgba(148,163,184,0.25) ${((val + 12) / 24) * 100}%, rgba(148,163,184,0.25) 100%)`,
                  height: '6px',
                  borderRadius: '9999px',
                }}
              />
              <span className="w-9 text-right font-mono text-xs tabular-nums font-semibold text-[#145CF0] dark:text-[#38D4FF]">
                {val > 0 ? `+${val}` : val}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                enabled: false,
                preset: 'flat',
                bands: [0, 0, 0, 0, 0],
                bassBoost: 0,
                loudness: 0,
              })
            }
            className="liquid-glass-orb min-h-[42px] px-4 rounded-full text-xs font-semibold text-[#0B162C] dark:text-[#D6EAFF] flex items-center gap-1.5 active:scale-95 transition-transform"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Mặc định</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-xs font-semibold text-white shadow-[0_6px_16px_rgba(22,101,248,0.38)] active:scale-95 transition-transform"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};

interface SleepTimerSheetProps {
  open: boolean;
  remainingSeconds: number | null;
  onSelectMinutes: (minutes: number | null) => void;
  onSelectSeconds?: (seconds: number, toastLabel: string) => void;
  onAddFiveMinutes: () => void;
  onClose: () => void;
}

export const SleepTimerSheet: React.FC<SleepTimerSheetProps> = ({
  open,
  remainingSeconds,
  onSelectMinutes,
  onSelectSeconds,
  onAddFiveMinutes,
  onClose,
}) => {
  const [customMode, setCustomMode] = useState<'duration' | 'clock'>('duration');
  const [customHours, setCustomHours] = useState('0');
  const [customMinutes, setCustomMinutes] = useState('20');
  const [targetClock, setTargetClock] = useState(() => getDefaultClockTime(new Date(), 30));
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCustomError(null);
    setTargetClock(getDefaultClockTime(new Date(), 30));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const presets = [10, 15, 30, 45, 60, 90];
  const durationPreview = computeCountdownSeconds(customHours, customMinutes);
  const clockPreview = computeSecondsUntilClockTime(targetClock);

  const commitSeconds = (seconds: number, toastLabel: string) => {
    if (onSelectSeconds) {
      onSelectSeconds(seconds, toastLabel);
    } else {
      onSelectMinutes(Math.max(1, Math.round(seconds / 60)));
    }
    onClose();
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customMode === 'duration') {
      const res = computeCountdownSeconds(customHours, customMinutes);
      if (!res.valid) {
        setCustomError(res.error || 'Thời gian chưa hợp lệ.');
        return;
      }
      setCustomError(null);
      commitSeconds(res.seconds, `Đã hẹn giờ tắt sau ${formatVietnameseDuration(res.seconds)}`);
    } else {
      const res = computeSecondsUntilClockTime(targetClock);
      if (!res.valid) {
        setCustomError(res.error || 'Giờ tắt chưa hợp lệ.');
        return;
      }
      setCustomError(null);
      commitSeconds(
        res.seconds,
        `Đã hẹn giờ tắt lúc ${res.formattedTime}${res.isTomorrow ? ' (ngày mai)' : ''}`
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Hẹn giờ tắt"
      onClick={onClose}
    >
      <div
        className="liquid-glass-sheet w-full max-w-md rounded-t-3xl md:rounded-3xl p-5 pb-7 max-h-[88dvh] overflow-y-auto no-scrollbar space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-white/40 mx-auto md:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8DA2FF] to-[#4F46E5] text-white flex items-center justify-center shadow-md shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                Hẹn giờ tắt
              </h2>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                Tự động tạm dừng video khi hết thời gian đếm ngược
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hẹn giờ"
            className="liquid-glass-orb w-10 h-10 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-95 transition-transform shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {remainingSeconds !== null && (
          <div className="liquid-glass-surface p-3.5 rounded-2xl flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-[11.5px] text-[#3730A3] dark:text-[#C7D2FE] truncate">
                Tắt lúc {formatShutoffClockTime(remainingSeconds)}
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#282099] dark:text-white leading-tight">
                {formatSleepCountdown(remainingSeconds)}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onAddFiveMinutes}
                className="liquid-glass-orb min-h-[40px] px-3 rounded-full text-xs font-semibold text-[#282099] dark:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>5 phút</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectMinutes(null);
                  onClose();
                }}
                className="min-h-[40px] px-3.5 rounded-full bg-[#FFE4E8]/80 dark:bg-[#4A1522]/75 backdrop-blur-md border border-[#FF6B7A]/35 text-xs font-semibold text-[#7D0D25] dark:text-[#FF8592] whitespace-nowrap shrink-0 active:scale-95 transition-transform"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        {/* Quick Presets */}
        <div className="grid grid-cols-3 gap-2">
          {presets.map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => {
                onSelectMinutes(min);
                onClose();
              }}
              className="liquid-glass-orb min-h-[46px] rounded-2xl hover:brightness-110 text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF] transition-all active:scale-95"
            >
              {min} phút
            </button>
          ))}
        </div>

        {/* Custom Time Entry Section */}
        <form
          onSubmit={handleCustomSubmit}
          className="liquid-glass-surface rounded-[22px] p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#38D4FF]" />
              <span>Tùy chỉnh thời gian</span>
            </span>
          </div>

          {/* Segmented Mode Switch: Đếm ngược | Giờ tắt cụ thể */}
          <div
            role="tablist"
            aria-label="Kiểu nhập thời gian tắt"
            className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black/5 dark:bg-white/[0.06] border border-white/40 dark:border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={customMode === 'duration'}
              onClick={() => {
                setCustomMode('duration');
                setCustomError(null);
              }}
              className={`min-h-[36px] px-3 rounded-full text-xs font-semibold transition-all ${
                customMode === 'duration'
                  ? 'bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-sm'
                  : 'text-[#465A7D] dark:text-[#9EB5D6] hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              Đếm ngược
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={customMode === 'clock'}
              onClick={() => {
                setCustomMode('clock');
                setCustomError(null);
              }}
              className={`min-h-[36px] px-3 rounded-full text-xs font-semibold transition-all ${
                customMode === 'clock'
                  ? 'bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-sm'
                  : 'text-[#465A7D] dark:text-[#9EB5D6] hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              Giờ tắt cụ thể
            </button>
          </div>

          {customMode === 'duration' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#465A7D] dark:text-[#9EB5D6] pl-1">
                  Số giờ
                </span>
                <div className="liquid-glass-orb rounded-2xl px-3 flex items-center justify-between gap-2 min-h-[46px] focus-within:ring-2 focus-within:ring-[#339BFF]/70">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={2}
                    aria-label="Nhập số giờ tắt"
                    value={customHours}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                      setCustomHours(digits);
                      setCustomError(null);
                    }}
                    placeholder="0"
                    className="w-full bg-transparent font-mono text-base font-bold tabular-nums text-[#0B162C] dark:text-white focus:outline-none"
                  />
                  <span className="text-xs font-semibold text-[#465A7D] dark:text-[#9EB5D6] shrink-0">
                    giờ
                  </span>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[#465A7D] dark:text-[#9EB5D6] pl-1">
                  Số phút
                </span>
                <div className="liquid-glass-orb rounded-2xl px-3 flex items-center justify-between gap-2 min-h-[46px] focus-within:ring-2 focus-within:ring-[#339BFF]/70">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={3}
                    aria-label="Nhập số phút tắt"
                    value={customMinutes}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
                      setCustomMinutes(digits);
                      setCustomError(null);
                    }}
                    placeholder="20"
                    className="w-full bg-transparent font-mono text-base font-bold tabular-nums text-[#0B162C] dark:text-white focus:outline-none"
                  />
                  <span className="text-xs font-semibold text-[#465A7D] dark:text-[#9EB5D6] shrink-0">
                    phút
                  </span>
                </div>
              </label>
            </div>
          ) : (
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#465A7D] dark:text-[#9EB5D6] pl-1">
                Chọn hoặc nhập giờ tự động tắt (24h)
              </span>
              <input
                type="time"
                aria-label="Nhập giờ tắt cụ thể"
                value={targetClock}
                onChange={(e) => {
                  setTargetClock(e.target.value);
                  setCustomError(null);
                }}
                className="liquid-glass-orb w-full min-h-[48px] px-4 rounded-2xl font-mono text-lg font-bold tabular-nums text-[#0B162C] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#339BFF]/70"
              />
            </label>
          )}

          {customError ? (
            <p role="alert" className="text-xs font-medium text-[#D92D4A] dark:text-[#FF7A8A]">
              {customError}
            </p>
          ) : customMode === 'duration' && durationPreview.valid ? (
            <p className="text-[11.5px] text-[#465A7D] dark:text-[#9EB5D6]">
              Sẽ tự động tắt sau{' '}
              <strong className="text-[#145CF0] dark:text-[#7FD9FF]">
                {formatVietnameseDuration(durationPreview.seconds)}
              </strong>{' '}
              (lúc {formatShutoffClockTime(durationPreview.seconds)})
            </p>
          ) : customMode === 'clock' && clockPreview.valid ? (
            <p className="text-[11.5px] text-[#465A7D] dark:text-[#9EB5D6]">
              Sẽ tự động tắt lúc{' '}
              <strong className="text-[#145CF0] dark:text-[#7FD9FF]">
                {clockPreview.formattedTime}
                {clockPreview.isTomorrow ? ' ngày mai' : ''}
              </strong>{' '}
              (sau {formatVietnameseDuration(clockPreview.seconds)})
            </p>
          ) : null}

          <button
            type="submit"
            className="w-full min-h-[44px] px-5 rounded-full bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white text-xs sm:text-[13px] font-bold shadow-[inset_0_1px_0.6px_rgba(255,255,255,0.45),0_8px_20px_rgba(22,101,248,0.38)] active:scale-[0.98] transition-all"
          >
            {customMode === 'clock' && clockPreview.valid
              ? `Hẹn tắt lúc ${clockPreview.formattedTime}`
              : 'Bắt đầu hẹn giờ'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface PasteLinkDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmitLink: (urlOrId: string) => Promise<string | null>;
}

export const PasteLinkDialog: React.FC<PasteLinkDialogProps> = ({
  open,
  onClose,
  onSubmitLink,
}) => {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSubmitting(true);
    setError(null);
    const err = await onSubmitLink(text.trim());
    setSubmitting(false);
    if (err) {
      setError(err);
    } else {
      setText('');
      onClose();
    }
  };

  const handleClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setText(clip.trim());
        setError(null);
      }
    } catch {
      setError('Trình duyệt chưa cấp quyền đọc bộ nhớ tạm, bạn có thể dán trực tiếp vào ô trên.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Mở từ đường dẫn YouTube"
      onClick={onClose}
    >
      <div
        className="liquid-glass-sheet w-full max-w-md rounded-3xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center text-center mb-4">
          <div className="w-12 h-12 rounded-[15px] bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center shadow-lg mb-3">
            <Link2 className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
            Mở từ đường dẫn YouTube
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Dán đường dẫn video YouTube vào đây"
            className="liquid-glass-surface w-full min-h-[46px] px-3.5 rounded-2xl focus:ring-2 focus:ring-[#3B95FF]/70 focus:outline-none text-sm text-[#0B162C] dark:text-white placeholder:text-[#6980A6]"
          />

          {error && <p className="text-xs text-[#D92D4A] dark:text-[#FF6B7A]">{error}</p>}

          <button
            type="button"
            onClick={handleClipboard}
            className="liquid-glass-orb w-full min-h-[42px] rounded-full text-xs font-semibold text-[#145CF0] dark:text-[#38D4FF] flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-[0.99] transition-all"
          >
            <ClipboardPaste className="w-4 h-4" />
            <span>Dán từ bộ nhớ tạm</span>
          </button>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="liquid-glass-orb min-h-[42px] px-4 rounded-full text-xs font-semibold text-[#465A7D] dark:text-[#D6EAFF] active:scale-95 transition-transform"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || !text.trim()}
              className="min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] disabled:opacity-45 text-xs font-semibold text-white flex items-center gap-1.5 shadow-[0_6px_16px_rgba(22,101,248,0.38)] active:scale-95 transition-transform"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>{submitting ? 'Đang mở...' : 'Phát ngay'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface PureFocusChromeProps {
  fitMode: FitMode;
  isRotatedLandscape?: boolean;
  onToggleFit: () => void;
  onExit: () => void;
}

export const PureFocusChrome: React.FC<PureFocusChromeProps> = ({
  fitMode,
  isRotatedLandscape = false,
  onToggleFit,
  onExit,
}) => {
  return (
    <div
      className={
        isRotatedLandscape
          ? 'fixed top-[max(14px,env(safe-area-inset-top))] left-[max(14px,env(safe-area-inset-left))] z-[60] origin-top-left'
          : 'fixed bottom-[max(16px,env(safe-area-inset-bottom))] right-[max(16px,env(safe-area-inset-right))] z-[60]'
      }
      style={
        isRotatedLandscape
          ? {
              transform: 'translateX(44px) rotate(90deg)',
            }
          : undefined
      }
    >
      <div className="liquid-glass-hud rounded-full p-1 flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleFit}
          className="min-h-[36px] px-3.5 rounded-full text-xs font-semibold text-white/95 flex items-center gap-1.5 hover:bg-white/15 active:scale-95 transition-all whitespace-nowrap"
        >
          {fitMode === 'fill' ? <Monitor className="w-4 h-4 text-[#38D4FF]" /> : <Maximize className="w-4 h-4 text-[#38D4FF]" />}
          <span>{fitMode === 'fill' ? 'Khít 16:9' : 'Phủ kín'}</span>
        </button>
        <div className="w-px h-5 bg-white/20" aria-hidden="true" />
        <button
          type="button"
          onClick={onExit}
          className="min-h-[36px] px-3.5 rounded-full bg-white/16 hover:bg-white/24 text-xs font-bold text-white flex items-center gap-1.5 active:scale-95 transition-all whitespace-nowrap"
        >
          <Minimize2 className="w-4 h-4 text-[#38D4FF]" />
          <span>Thu nhỏ dọc</span>
        </button>
      </div>
    </div>
  );
};

interface ShareVideoSheetProps {
  open: boolean;
  video: VideoItem | null;
  currentTime: number;
  onClose: () => void;
  onToast: (message: string) => void;
}

export const ShareVideoSheet: React.FC<ShareVideoSheetProps> = ({
  open,
  video,
  currentTime,
  onClose,
  onToast,
}) => {
  const [includeTimestamp, setIncludeTimestamp] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !video) return null;

  const startSec = Math.max(0, Math.floor(currentTime));
  const shareUrl =
    includeTimestamp && startSec > 0
      ? `https://youtu.be/${video.id}?t=${startSec}`
      : `https://youtu.be/${video.id}`;

  const handleCopy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(shareUrl);
      ok = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      onToast('Đã sao chép đường dẫn video');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onToast('Hãy chạm giữ đường dẫn để sao chép');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({
          title: video.title,
          text: `${video.title} — ${video.channelName}`,
          url: shareUrl,
        });
        onClose();
        return;
      } catch {
        // user dismissed or unsupported in iframe -> fallback to copy
      }
    }
    await handleCopy();
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(video.title);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Chia sẻ video"
      onClick={onClose}
    >
      <div
        className="liquid-glass-sheet w-full max-w-md rounded-t-3xl md:rounded-3xl p-5 pb-7 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-white/40 mx-auto md:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center shadow-md">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                Chia sẻ video
              </h2>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                Sao chép liên kết hoặc gửi nhanh cho bạn bè
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chia sẻ"
            className="liquid-glass-orb w-10 h-10 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Preview Card */}
        <div className="liquid-glass-surface p-2.5 rounded-2xl flex items-center gap-3">
          <img
            src={video.thumbnail}
            alt={video.title}
            referrerPolicy="no-referrer"
            className="w-24 aspect-video rounded-xl object-cover bg-black shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#0B162C] dark:text-[#F2F7FF] line-clamp-2 leading-snug">
              {video.title}
            </p>
            <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate mt-1">
              {video.channelName}
            </p>
          </div>
        </div>

        {/* Share URL + One-Tap Copy */}
        <div className="liquid-glass-surface p-1.5 pl-3.5 rounded-full flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Đường dẫn chia sẻ video"
            className="flex-1 min-w-0 bg-transparent text-xs font-mono text-[#0B162C] dark:text-[#DCEBFF] focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[38px] px-4 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-sm active:scale-95 transition-transform"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
          </button>
        </div>

        {/* Start at current timestamp toggle (exact YouTube Share feature) */}
        {startSec > 0 && (
          <label className="liquid-glass-surface px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#38D4FF]" />
              <span>Bắt đầu tại {formatVideoTimestamp(startSec)}</span>
            </span>
            <input
              type="checkbox"
              checked={includeTimestamp}
              onChange={(e) => setIncludeTimestamp(e.target.checked)}
              className="w-4 h-4 accent-[#1665F8] rounded cursor-pointer"
            />
          </label>
        )}

        {/* Quick Share Apps */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={handleNativeShare}
            className="liquid-glass-orb py-3 px-1.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[#0B162C] dark:text-[#F2F7FF] active:scale-95 transition-transform"
          >
            <Share2 className="w-4 h-4 text-[#38D4FF]" />
            <span className="text-[11px] font-semibold">Thiết bị</span>
          </button>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-glass-orb py-3 px-1.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[#0B162C] dark:text-[#F2F7FF] active:scale-95 transition-transform"
          >
            <span className="text-xs font-black text-[#1877F2]">f</span>
            <span className="text-[11px] font-semibold">Facebook</span>
          </a>
          <a
            href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-glass-orb py-3 px-1.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[#0B162C] dark:text-[#F2F7FF] active:scale-95 transition-transform"
          >
            <Send className="w-4 h-4 text-[#26A5E4]" />
            <span className="text-[11px] font-semibold">Telegram</span>
          </a>
          <a
            href={`https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`}
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-glass-orb py-3 px-1.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[#0B162C] dark:text-[#F2F7FF] active:scale-95 transition-transform"
          >
            <span className="text-xs font-black">X</span>
            <span className="text-[11px] font-semibold">X / Tweet</span>
          </a>
        </div>
      </div>
    </div>
  );
};
