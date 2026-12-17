import React, { useState } from 'react';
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
} from 'lucide-react';
import type { EqSettings, FitMode } from '../types/video';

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
        className="w-full max-w-lg bg-[#FAFDFF] dark:bg-[#10131B] border-t md:border border-[#B3CFF5] dark:border-[#2D3A54] rounded-t-3xl md:rounded-3xl p-5 pb-7 shadow-2xl max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-400/50 mx-auto mb-4 md:hidden" />

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center">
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
            className="w-10 h-10 rounded-xl bg-[#E3EEFD] dark:bg-[#171C28] text-[#0B162C] dark:text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Enable Switch */}
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#E3EEFD]/70 dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] mb-4">
          <span className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
            Bật chỉnh âm thanh
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={eq.enabled}
            onClick={() => onChange({ ...eq, enabled: !eq.enabled })}
            className={`relative w-12 h-7 rounded-full transition-colors ${
              eq.enabled ? 'bg-[#1665F8]' : 'bg-slate-400/40 dark:bg-[#202738]'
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
                className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold border transition-all ${
                  active
                    ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white border-white/50'
                    : 'bg-white dark:bg-[#171C28] text-[#0B162C] dark:text-[#9EB5D6] border-[#B3CFF5]/60 dark:border-[#2D3A54]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* 5 Bands */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] space-y-3 mb-4">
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
            className="min-h-[42px] px-4 rounded-xl bg-[#E3EEFD] dark:bg-[#171C28] text-xs font-semibold text-[#0B162C] dark:text-[#D6EAFF] flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Mặc định</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-xs font-semibold text-white"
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
  onAddFiveMinutes: () => void;
  onClose: () => void;
}

export const SleepTimerSheet: React.FC<SleepTimerSheetProps> = ({
  open,
  remainingSeconds,
  onSelectMinutes,
  onAddFiveMinutes,
  onClose,
}) => {
  if (!open) return null;

  const presets = [10, 15, 30, 45, 60, 90];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Hẹn giờ tắt"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FAFDFF] dark:bg-[#10131B] border-t md:border border-[#B3CFF5] dark:border-[#2D3A54] rounded-t-3xl md:rounded-3xl p-5 pb-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-400/50 mx-auto mb-4 md:hidden" />

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8DA2FF] to-[#4F46E5] text-white flex items-center justify-center">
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
            className="w-10 h-10 rounded-xl bg-[#E3EEFD] dark:bg-[#171C28] text-[#0B162C] dark:text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {remainingSeconds !== null && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#E4E4FF] dark:bg-[#1D2554] flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-[#282099] dark:text-[#DDE3FF]">Đang đếm ngược</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#282099] dark:text-white">
                {String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:
                {String(remainingSeconds % 60).padStart(2, '0')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onAddFiveMinutes}
                className="min-h-[38px] px-3 rounded-xl bg-white/80 dark:bg-[#2C3775] text-xs font-semibold text-[#282099] dark:text-white flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>5 phút</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectMinutes(null);
                  onClose();
                }}
                className="min-h-[38px] px-3 rounded-xl bg-[#FFE4E8] dark:bg-[#4A1522] text-xs font-semibold text-[#7D0D25] dark:text-[#FF6B7A]"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {presets.map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => {
                onSelectMinutes(min);
                onClose();
              }}
              className="min-h-[46px] rounded-2xl bg-[#E3EEFD] dark:bg-[#171C28] hover:bg-[#1665F8] hover:text-white border border-[#B3CFF5]/60 dark:border-[#2D3A54] text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF] transition-colors"
            >
              {min} phút
            </button>
          ))}
        </div>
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
        className="w-full max-w-md rounded-3xl p-5 bg-[#FAFDFF] dark:bg-[#10131B] border border-[#B3CFF5] dark:border-[#2D3A54] shadow-2xl"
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
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Dán đường dẫn video YouTube vào đây"
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-white dark:bg-[#090B10] border border-[#B3CFF5] dark:border-[#2D3A54] focus:border-[#3B95FF] focus:outline-none text-sm text-[#0B162C] dark:text-white placeholder:text-[#6980A6]"
          />

          {error && <p className="text-xs text-[#D92D4A] dark:text-[#FF6B7A]">{error}</p>}

          <button
            type="button"
            onClick={handleClipboard}
            className="w-full min-h-[42px] rounded-xl border border-[#B3CFF5] dark:border-[#2D3A54] text-xs font-semibold text-[#145CF0] dark:text-[#3B95FF] flex items-center justify-center gap-1.5 hover:bg-[#E3EEFD]/50 dark:hover:bg-[#171C28]"
          >
            <ClipboardPaste className="w-4 h-4" />
            <span>Dán từ bộ nhớ tạm</span>
          </button>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-[#465A7D] dark:text-[#9EB5D6]"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || !text.trim()}
              className="min-h-[42px] px-5 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] disabled:opacity-45 text-xs font-semibold text-white flex items-center gap-1.5"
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
  onToggleFit: () => void;
  onExit: () => void;
}

export const PureFocusChrome: React.FC<PureFocusChromeProps> = ({
  fitMode,
  onToggleFit,
  onExit,
}) => {
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex items-center gap-2">
      <button
        type="button"
        onClick={onToggleFit}
        className="min-h-[42px] px-3.5 rounded-2xl bg-black/70 backdrop-blur-xl border border-white/25 text-xs font-semibold text-white flex items-center gap-1.5 hover:bg-black/85 active:scale-95 transition-all"
      >
        {fitMode === 'fill' ? <Monitor className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
        <span>{fitMode === 'fill' ? 'Khít khung 16:9' : 'Phủ kín màn hình'}</span>
      </button>
      <button
        type="button"
        onClick={onExit}
        className="min-h-[42px] px-4 rounded-2xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] border border-white/50 text-xs font-bold text-white flex items-center gap-1.5 shadow-xl active:scale-95 transition-all"
      >
        <Minimize2 className="w-4 h-4" />
        <span>Thoát tập trung</span>
      </button>
    </div>
  );
};
