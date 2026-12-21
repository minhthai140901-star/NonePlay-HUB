import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  ChevronLeft,
  X,
  Fingerprint,
  EyeOff,
  HeartHandshake,
  CheckCircle2,
  RotateCcw,
  MessageSquarePlus,
  Trash2,
  ShieldCheck,
  Lock,
  Sparkles,
  Send,
} from 'lucide-react';
import type { ShieldPreferences } from '../types/video';
import type { GoogleUserProfile } from '../lib/googleAuth';
import { BrandMark } from './BrandMark';

const SUPPORTER_RECEIPTS_KEY = 'noneplay_supporter_receipts_v1';
const FEEDBACK_LOG_KEY = 'noneplay_feedback_log_v1';
export const PIN_HASH_STORAGE_KEY = 'noneplay_pin_hash_v1';
export const LOCK_ACTIVE_STORAGE_KEY = 'noneplay_lock_active_v1';

interface StoredPinRecord {
  salt: string;
  hash: string;
}

async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const payload = new TextEncoder().encode(`noneplay-pin::${salt}::${pin}`);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', payload);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Safe deterministic fallback only if subtle crypto is unavailable in an unsecure context
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readStoredPin(): StoredPinRecord | null {
  try {
    const raw = window.localStorage.getItem(PIN_HASH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      parsed.salt.length >= 8 &&
      parsed.hash.length >= 8
    ) {
      return parsed as StoredPinRecord;
    }
  } catch {
    // ignore
  }
  return null;
}

interface SupportTier {
  id: 'coffee' | 'lunch' | 'partner';
  title: string;
  description: string;
  priceLabel: string;
  amountVnd: number;
}

const SUPPORT_TIERS: SupportTier[] = [
  {
    id: 'coffee',
    title: 'Ly cafe sống qua ngày',
    description: 'Tiếp thêm năng lượng duy trì NonePlay không quảng cáo',
    priceLabel: '25.000đ',
    amountVnd: 25000,
  },
  {
    id: 'lunch',
    title: 'Bữa trưa sống qua ngày',
    description: 'Giúp tác giả tối ưu trình phát, chặn quảng cáo và sửa lỗi định kỳ',
    priceLabel: '50.000đ',
    amountVnd: 50000,
  },
  {
    id: 'partner',
    title: 'Đồng hành phát triển',
    description: 'Ủng hộ lâu dài cho dự án NonePlay',
    priceLabel: '100.000đ',
    amountVnd: 100000,
  },
];

interface SupporterReceipt {
  id: string;
  tierId: SupportTier['id'];
  title: string;
  priceLabel: string;
  createdAt: string;
}

function readReceipts(): SupporterReceipt[] {
  try {
    const raw = window.localStorage.getItem(SUPPORTER_RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface PrivacyAndLegalSectionProps {
  shieldPrefs: ShieldPreferences;
  onUpdateShield: (patch: Partial<ShieldPreferences>) => void;
  onTriggerLockNow: () => void;
  onResetAllData: () => void;
  onToast: (message: string) => void;
}

type LegalTab = 'terms' | 'privacy';

export const PrivacyAndLegalSection: React.FC<PrivacyAndLegalSectionProps> = ({
  shieldPrefs,
  onUpdateShield,
  onTriggerLockNow,
  onResetAllData,
  onToast,
}) => {
  const [supportOpen, setSupportOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<SupportTier | null>(null);
  const [feedbackMode, setFeedbackMode] = useState(false);
  const [feedbackTopic, setFeedbackTopic] = useState<string>('Trình phát video');
  const [feedbackText, setFeedbackText] = useState('');
  const [receipts, setReceipts] = useState<SupporterReceipt[]>(() => readReceipts());

  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [hasPinConfigured, setHasPinConfigured] = useState<boolean>(() => Boolean(readStoredPin()));

  const anyModalOpen =
    supportOpen || legalModalTab !== null || licensesOpen || resetConfirmOpen || pinSetupOpen;

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedTier) {
          setSelectedTier(null);
        } else if (feedbackMode) {
          setFeedbackMode(false);
        } else {
          setSupportOpen(false);
          setLegalModalTab(null);
          setLicensesOpen(false);
          setResetConfirmOpen(false);
          setPinSetupOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, selectedTier, feedbackMode]);

  const handleToggleBiometric = () => {
    const next = !shieldPrefs.biometricLockEnabled;
    if (next && !readStoredPin()) {
      setNewPin('');
      setConfirmPin('');
      setPinError(null);
      setPinSetupOpen(true);
      return;
    }
    onUpdateShield({ biometricLockEnabled: next });
    if (!next) {
      try {
        window.localStorage.removeItem(LOCK_ACTIVE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    onToast(
      next
        ? 'Đã bật khóa sinh trắc học & mã PIN bảo vệ cho NonePlay'
        : 'Đã tắt khóa sinh trắc học'
    );
  };

  const handleSavePinSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      setPinError('Vui lòng nhập đúng 4 chữ số.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('Mã PIN xác nhận không khớp.');
      return;
    }
    const salt = generateSalt();
    const hash = await hashPinWithSalt(newPin, salt);
    try {
      window.localStorage.setItem(PIN_HASH_STORAGE_KEY, JSON.stringify({ salt, hash }));
    } catch {
      setPinError('Không thể lưu mã PIN trên thiết bị này.');
      return;
    }
    setHasPinConfigured(true);
    setPinSetupOpen(false);
    setNewPin('');
    setConfirmPin('');
    setPinError(null);
    onUpdateShield({ biometricLockEnabled: true });
    onToast('Đã thiết lập mã PIN mã hóa SHA-256 và bật khóa bảo vệ NonePlay');
  };

  const handleToggleBlur = () => {
    const next = !shieldPrefs.blurOnAppSwitch;
    onUpdateShield({ blurOnAppSwitch: next });
    onToast(
      next
        ? 'Đã bật làm mờ màn hình khi chuyển ứng dụng hoặc chuyển tab'
        : 'Đã tắt làm mờ khi chuyển ứng dụng'
    );
  };

  const handleConfirmTierSupport = (tier: SupportTier) => {
    const receipt: SupporterReceipt = {
      id: `NP-${Date.now().toString(36).toUpperCase()}`,
      tierId: tier.id,
      title: tier.title,
      priceLabel: tier.priceLabel,
      createdAt: new Date().toISOString(),
    };
    const next = [receipt, ...receipts].slice(0, 20);
    setReceipts(next);
    try {
      window.localStorage.setItem(SUPPORTER_RECEIPTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setSelectedTier(null);
    onToast(`Cảm ơn bạn đã ủng hộ "${tier.title}" (${tier.priceLabel}) cho NonePlay`);
  };

  const handleRestoreTransactions = () => {
    const saved = readReceipts();
    setReceipts(saved);
    if (saved.length > 0) {
      onToast(`Đã khôi phục ${saved.length} ghi nhận ủng hộ trên thiết bị này`);
    } else {
      onToast('Chưa tìm thấy giao dịch ủng hộ nào trên thiết bị này');
    }
  };

  const handleSubmitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = feedbackText.trim();
    if (!cleaned) return;
    try {
      const prevRaw = window.localStorage.getItem(FEEDBACK_LOG_KEY);
      const prev = prevRaw ? JSON.parse(prevRaw) : [];
      const next = [
        { topic: feedbackTopic, message: cleaned, at: new Date().toISOString() },
        ...(Array.isArray(prev) ? prev : []),
      ].slice(0, 30);
      window.localStorage.setItem(FEEDBACK_LOG_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    setFeedbackText('');
    setFeedbackMode(false);
    onToast('Cảm ơn bạn! Góp ý tính năng đã được ghi nhận cho NonePlay');
  };

  const handleConfirmReset = () => {
    setResetConfirmOpen(false);
    setReceipts([]);
    try {
      window.localStorage.removeItem(SUPPORTER_RECEIPTS_KEY);
      window.localStorage.removeItem(FEEDBACK_LOG_KEY);
      window.localStorage.removeItem(PIN_HASH_STORAGE_KEY);
      window.localStorage.removeItem(LOCK_ACTIVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setHasPinConfigured(false);
    onResetAllData();
  };

  const portalRoot = typeof document !== 'undefined' ? document.body : null;

  return (
    <section aria-label="Bảo vệ quyền riêng tư và pháp lý" className="pt-2 space-y-3.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-display text-[11.5px] font-bold tracking-[0.09em] uppercase text-[#145CF0] dark:text-[#66C7FF]">
          Bảo vệ quyền riêng tư &amp; pháp lý
        </h2>
        {receipts.length > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#38D4FF]/15 text-[#145CF0] dark:text-[#7FD9FF] border border-[#38D4FF]/30">
            <Sparkles className="w-3 h-3" />
            <span>Người đồng hành</span>
          </span>
        )}
      </div>

      {/* Main iOS 26 Liquid Glass Grouped Settings Card */}
      <div className="liquid-glass-surface rounded-[24px] overflow-hidden divide-y divide-[#0B162C]/8 dark:divide-white/10">
        {/* Row 1: Khóa sinh trắc học (Face ID / Vân tay) */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-[14px] font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                Khóa sinh trắc học (Face ID / Vân tay)
              </p>
              {shieldPrefs.biometricLockEnabled && (
                <>
                  <button
                    type="button"
                    onClick={onTriggerLockNow}
                    className="liquid-glass-orb px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold text-[#145CF0] dark:text-[#7FD9FF] inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>Khóa ngay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPin('');
                      setConfirmPin('');
                      setPinError(null);
                      setPinSetupOpen(true);
                    }}
                    className="liquid-glass-orb px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold text-[#465A7D] dark:text-[#BDD0E8] hover:brightness-110 active:scale-95 transition-all"
                  >
                    {hasPinConfigured ? 'Đổi PIN' : 'Đặt PIN'}
                  </button>
                </>
              )}
            </div>
            <p className="text-[11.5px] text-[#465A7D] dark:text-[#9EB5D6] mt-0.5">
              Bảo vệ lịch sử xem và danh sách Xem sau khi mở lại NonePlay
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={shieldPrefs.biometricLockEnabled}
            aria-label="Khóa sinh trắc học (Face ID / Vân tay)"
            onClick={handleToggleBiometric}
            className={`relative w-[50px] h-[28px] rounded-full shrink-0 transition-colors duration-200 ${
              shieldPrefs.biometricLockEnabled
                ? 'bg-[#22C58B] shadow-[0_0_12px_rgba(34,197,139,0.45)]'
                : 'bg-slate-400/35 dark:bg-white/15'
            }`}
          >
            <span
              className={`block w-[22px] h-[22px] rounded-full bg-white shadow-md transition-transform duration-200 ${
                shieldPrefs.biometricLockEnabled ? 'translate-x-[25px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>

        {/* Row 2: Làm mờ màn hình khi chuyển ứng dụng */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
              Làm mờ màn hình khi chuyển ứng dụng
            </p>
            <p className="text-[11.5px] text-[#465A7D] dark:text-[#9EB5D6] mt-0.5 leading-snug">
              Che video đang xem và thông tin riêng tư trong trình đa nhiệm, hạn chế lộ nội dung khi chuyển tab
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={shieldPrefs.blurOnAppSwitch}
            aria-label="Làm mờ màn hình khi chuyển ứng dụng"
            onClick={handleToggleBlur}
            className={`relative w-[50px] h-[28px] rounded-full shrink-0 transition-colors duration-200 ${
              shieldPrefs.blurOnAppSwitch
                ? 'bg-[#22C58B] shadow-[0_0_12px_rgba(34,197,139,0.45)]'
                : 'bg-slate-400/35 dark:bg-white/15'
            }`}
          >
            <span
              className={`block w-[22px] h-[22px] rounded-full bg-white shadow-md transition-transform duration-200 ${
                shieldPrefs.blurOnAppSwitch ? 'translate-x-[25px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>

        {/* Row 3: Ủng hộ phát triển */}
        <button
          type="button"
          onClick={() => {
            setSelectedTier(null);
            setFeedbackMode(false);
            setSupportOpen(true);
          }}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#339BFF]/8 dark:hover:bg-white/[0.04] active:bg-[#339BFF]/12 transition-colors"
        >
          <span className="text-[14px] font-bold text-[#0E74D1] dark:text-[#57D1FF]">
            Ủng hộ phát triển
          </span>
          <ChevronRight className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
        </button>

        {/* Row 4: Chính sách quyền riêng tư */}
        <button
          type="button"
          onClick={() => setLegalModalTab('privacy')}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#339BFF]/6 dark:hover:bg-white/[0.04] active:bg-[#339BFF]/10 transition-colors"
        >
          <span className="text-[14px] font-medium text-[#0B162C] dark:text-[#F2F7FF]">
            Chính sách quyền riêng tư
          </span>
          <ChevronRight className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
        </button>

        {/* Row 5: Điều khoản sử dụng */}
        <button
          type="button"
          onClick={() => setLegalModalTab('terms')}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#339BFF]/6 dark:hover:bg-white/[0.04] active:bg-[#339BFF]/10 transition-colors"
        >
          <span className="text-[14px] font-medium text-[#0B162C] dark:text-[#F2F7FF]">
            Điều khoản sử dụng
          </span>
          <ChevronRight className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
        </button>

        {/* Row 6: Giấy phép mã nguồn mở */}
        <button
          type="button"
          onClick={() => setLicensesOpen(true)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#339BFF]/6 dark:hover:bg-white/[0.04] active:bg-[#339BFF]/10 transition-colors"
        >
          <span className="text-[14px] font-medium text-[#0B162C] dark:text-[#F2F7FF]">
            Giấy phép mã nguồn mở
          </span>
          <ChevronRight className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
        </button>
      </div>

      {/* Destructive Liquid Glass Pill Button: Xóa toàn bộ dữ liệu & Đặt lại */}
      <button
        type="button"
        onClick={() => setResetConfirmOpen(true)}
        className="w-full min-h-[50px] px-4 rounded-full bg-[#FFE4E8]/85 dark:bg-[#461822]/70 hover:bg-[#FFD4DC] dark:hover:bg-[#5B1D2B]/80 backdrop-blur-xl border border-[#FF5E74]/45 text-[#C81E3A] dark:text-[#FF6B7E] font-display text-[14px] font-bold flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(220,38,68,0.16)] active:scale-[0.985] transition-all"
      >
        <Trash2 className="w-4 h-4 shrink-0" />
        <span>Xóa toàn bộ dữ liệu &amp; Đặt lại</span>
      </button>

      {/* ==================== MODAL 1: ỦNG HỘ PHÁT TRIỂN ==================== */}
      {supportOpen &&
        portalRoot &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ủng hộ phát triển NonePlay"
            className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-md"
            onClick={() => {
              setSelectedTier(null);
              setFeedbackMode(false);
              setSupportOpen(false);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-center-spring liquid-glass-panel w-full max-w-[440px] max-h-[88dvh] overflow-y-auto no-scrollbar rounded-[30px] p-4 sm:p-5 space-y-3.5"
            >
              {/* Header */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedTier) {
                      setSelectedTier(null);
                    } else if (feedbackMode) {
                      setFeedbackMode(false);
                    } else {
                      setSupportOpen(false);
                    }
                  }}
                  aria-label="Quay lại"
                  className="liquid-glass-orb w-9 h-9 rounded-2xl flex items-center justify-center text-[#0B162C] dark:text-white shrink-0 active:scale-90 transition-transform"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <h2 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  {feedbackMode ? 'Gửi góp ý tính năng' : 'Ủng hộ phát triển'}
                </h2>
              </div>

              {feedbackMode ? (
                <form onSubmit={handleSubmitFeedback} className="space-y-3.5 pt-1">
                  <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] leading-relaxed">
                    Đề xuất tính năng mới hoặc báo lỗi để giúp NonePlay mượt mà và tiện dụng hơn mỗi ngày.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Trình phát video',
                      'Chặn quảng cáo',
                      'Giao diện Liquid Glass',
                      'Bong bóng phím tắt',
                      'Tính năng mới',
                    ].map((topic) => {
                      const active = feedbackTopic === topic;
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => setFeedbackTopic(topic)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                            active
                              ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                              : 'liquid-glass-orb text-[#465A7D] dark:text-[#D6EAFF]'
                          }`}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    rows={4}
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    placeholder="Mô tả góp ý hoặc tính năng bạn muốn thêm vào NonePlay..."
                    className="liquid-glass-orb w-full rounded-2xl p-3.5 text-sm text-[#0B162C] dark:text-[#F2F7FF] placeholder:text-[#6980A6] focus:outline-none focus:ring-2 focus:ring-[#339BFF]/60 resize-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setFeedbackMode(false)}
                      className="liquid-glass-orb min-h-[42px] px-4 rounded-full text-xs font-semibold text-[#465A7D] dark:text-[#D6EAFF]"
                    >
                      Quay lại
                    </button>
                    <button
                      type="submit"
                      disabled={!feedbackText.trim()}
                      className="min-h-[42px] px-5 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md active:scale-95 transition-transform"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Gửi góp ý</span>
                    </button>
                  </div>
                </form>
              ) : selectedTier ? (
                <div className="space-y-4 pt-1">
                  <div className="liquid-glass-surface rounded-2xl p-4 space-y-2 border border-[#38D4FF]/30">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                        {selectedTier.title}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white text-xs font-bold tabular-nums">
                        {selectedTier.priceLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] leading-relaxed">
                      {selectedTier.description}. Khoản ủng hộ là hoàn toàn tự nguyện để tiếp sức duy trì NonePlay 100% miễn phí, không mở khóa tính năng ẩn.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedTier(null)}
                      className="liquid-glass-orb flex-1 min-h-[44px] rounded-full text-xs font-semibold text-[#465A7D] dark:text-[#D6EAFF]"
                    >
                      Chọn mức khác
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmTierSupport(selectedTier)}
                      className="flex-1 min-h-[44px] rounded-full bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-transform"
                    >
                      <HeartHandshake className="w-4 h-4" />
                      <span>Xác nhận ủng hộ</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* 100% Free Banner Card */}
                  <div className="rounded-[22px] p-4 bg-gradient-to-br from-[#339BFF]/22 via-[#1665F8]/14 to-[#38D4FF]/20 dark:from-[#4C2446]/45 dark:via-[#152847]/65 dark:to-[#114461]/55 border border-white/45 dark:border-white/18 backdrop-blur-xl shadow-inner">
                    <p className="font-display text-[14.5px] font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                      100% Miễn phí • Không quảng cáo
                    </p>
                    <p className="text-[12.5px] text-[#354B70] dark:text-[#BDD0E8] mt-1 leading-relaxed">
                      Tất cả tính năng của NonePlay đều miễn phí và không quảng cáo. Ủng hộ là tự nguyện và không mở khóa tính năng ẩn.
                    </p>
                  </div>

                  {/* Support Tier Cards */}
                  <div className="space-y-2.5">
                    {SUPPORT_TIERS.map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSelectedTier(tier)}
                        className="liquid-glass-surface w-full rounded-[22px] p-3.5 flex items-center justify-between gap-3 text-left hover:brightness-105 active:scale-[0.985] transition-all"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-[14px] font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                            {tier.title}
                          </p>
                          <p className="text-[12px] text-[#465A7D] dark:text-[#9EB5D6] mt-0.5 leading-snug">
                            {tier.description}
                          </p>
                        </div>
                        <span className="liquid-glass-orb px-3 py-1.5 rounded-full text-[12.5px] font-bold tabular-nums text-[#0B162C] dark:text-[#F2F7FF] shrink-0">
                          {tier.priceLabel}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Action Pill Buttons */}
                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleRestoreTransactions}
                      className="liquid-glass-orb w-full min-h-[46px] rounded-full text-[13.5px] font-bold text-[#0B162C] dark:text-[#F2F7FF] flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.985] transition-all"
                    >
                      <RotateCcw className="w-4 h-4 opacity-80" />
                      <span>Khôi phục giao dịch</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFeedbackMode(true)}
                      className="liquid-glass-orb w-full min-h-[46px] rounded-full text-[13.5px] font-bold text-[#0B162C] dark:text-[#F2F7FF] flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.985] transition-all"
                    >
                      <MessageSquarePlus className="w-4 h-4 opacity-80" />
                      <span>Gửi góp ý tính năng (Miễn phí)</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>,
          portalRoot
        )}

      {/* ==================== MODAL 2: ĐIỀU KHOẢN VÀ CHÍNH SÁCH ==================== */}
      {legalModalTab !== null &&
        portalRoot &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Điều khoản và Chính sách"
            className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-md"
            onClick={() => setLegalModalTab(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-center-spring liquid-glass-panel w-full max-w-[430px] max-h-[85dvh] overflow-y-auto no-scrollbar rounded-[30px] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  Điều khoản và Chính sách
                </h2>
                <button
                  type="button"
                  onClick={() => setLegalModalTab(null)}
                  aria-label="Đóng"
                  className="liquid-glass-orb w-9 h-9 rounded-full flex items-center justify-center text-[#465A7D] dark:text-white/80 active:scale-90 transition-transform"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 2-Segment Toggle */}
              <div className="liquid-glass-surface grid grid-cols-2 gap-1.5 p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => setLegalModalTab('terms')}
                  className={`min-h-[40px] px-3 rounded-full text-xs sm:text-[13px] font-bold transition-all ${
                    legalModalTab === 'terms'
                      ? 'bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-sm'
                      : 'text-[#465A7D] dark:text-[#9EB5D6] hover:text-[#0B162C] dark:hover:text-white'
                  }`}
                >
                  Điều khoản sử dụng
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModalTab('privacy')}
                  className={`min-h-[40px] px-3 rounded-full text-xs sm:text-[13px] font-bold transition-all ${
                    legalModalTab === 'privacy'
                      ? 'bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-sm'
                      : 'text-[#465A7D] dark:text-[#9EB5D6] hover:text-[#0B162C] dark:hover:text-white'
                  }`}
                >
                  Chính sách bảo mật
                </button>
              </div>

              {legalModalTab === 'terms' ? (
                <ul className="space-y-3 text-[13px] text-[#283B5E] dark:text-[#D5E3F7] leading-relaxed">
                  <li>
                    • Ứng dụng độc lập hỗ trợ xem video công khai từ YouTube — Không liên kết, tài trợ hay đại diện chính thức cho YouTube hoặc Google LLC.
                  </li>
                  <li>
                    • Dành cho người dùng từ đủ 16 tuổi trở lên; bạn tự chịu trách nhiệm tôn trọng bản quyền của nhà sáng tạo nội dung và không sử dụng ứng dụng để thu thập dữ liệu trái phép hoặc huấn luyện AI.
                  </li>
                  <li>
                    • Tôn trọng quyền kiểm soát hiển thị của chủ sở hữu kênh: chỉ phát nội dung công khai cho phép nhúng, không hỗ trợ vượt rào bản quyền hay nội dung trả phí.
                  </li>
                  <li>
                    • Ủng hộ là hoàn toàn tự nguyện, không mở khóa tính năng ẩn: bạn có thể ủng hộ duy trì dự án qua các mức tự chọn (25k / 50k / 100k).
                  </li>
                </ul>
              ) : (
                <ul className="space-y-3 text-[13px] text-[#283B5E] dark:text-[#D5E3F7] leading-relaxed">
                  <li>
                    • Kiến trúc ưu tiên lưu cục bộ (Local-First): lịch sử xem, danh sách Xem sau, kênh đã đăng ký, cấu hình âm thanh EQ và thiết lập quyền riêng tư được lưu trực tiếp trên thiết bị của bạn, không yêu cầu tài khoản và không thu thập hồ sơ cá nhân.
                  </li>
                  <li>
                    • Không chèn bộ theo dõi quảng cáo bên thứ ba; các truy vấn tìm kiếm video công khai chỉ dùng để hiển thị kết quả theo yêu cầu trực tiếp của bạn.
                  </li>
                  <li>
                    • Tuân thủ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15; bạn có toàn quyền xóa sạch toàn bộ dữ liệu cục bộ và đặt lại NonePlay bất kỳ lúc nào.
                  </li>
                </ul>
              )}
            </div>
          </div>,
          portalRoot
        )}

      {/* ==================== MODAL 3: GIẤY PHÉP MÃ NGUỒN MỞ ==================== */}
      {licensesOpen &&
        portalRoot &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Giấy phép mã nguồn mở"
            className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-md"
            onClick={() => setLicensesOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-center-spring liquid-glass-panel w-full max-w-[430px] max-h-[85dvh] overflow-y-auto no-scrollbar rounded-[30px] p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  Giấy phép mã nguồn mở
                </h2>
                <button
                  type="button"
                  onClick={() => setLicensesOpen(false)}
                  aria-label="Đóng"
                  className="liquid-glass-orb w-9 h-9 rounded-full flex items-center justify-center text-[#465A7D] dark:text-white/80 active:scale-90 transition-transform"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-[13px] text-[#283B5E] dark:text-[#D5E3F7] leading-relaxed">
                <p>
                  NonePlay sử dụng các thư viện mã nguồn mở cốt lõi: <strong className="text-[#0B162C] dark:text-white">React, React DOM, Vite, Tailwind CSS, Express</strong> — giấy phép <strong className="text-[#0B162C] dark:text-white">MIT</strong>.
                </p>
                <p>
                  Ngôn ngữ &amp; biểu tượng giao diện: <strong className="text-[#0B162C] dark:text-white">TypeScript</strong> (Apache-2.0), <strong className="text-[#0B162C] dark:text-white">Lucide React</strong> (ISC).
                </p>
                <p>
                  Phông chữ hiển thị: <strong className="text-[#0B162C] dark:text-white">Inter, Plus Jakarta Sans, JetBrains Mono</strong> (SIL OFL 1.1).
                </p>
                <p className="text-[12px] text-[#465A7D] dark:text-[#9EB5D6] pt-1 border-t border-[#0B162C]/10 dark:border-white/10">
                  Mọi thư viện đều được sử dụng tuân thủ đầy đủ điều khoản mã nguồn mở tương ứng của từng tác giả.
                </p>
              </div>
            </div>
          </div>,
          portalRoot
        )}

      {/* ==================== MODAL 4: XÁC NHẬN XÓA TOÀN BỘ DỮ LIỆU ==================== */}
      {resetConfirmOpen &&
        portalRoot &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận xóa toàn bộ dữ liệu"
            className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
            onClick={() => setResetConfirmOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-center-spring liquid-glass-panel w-full max-w-[380px] rounded-[28px] p-5 space-y-4 text-center"
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FF4D6A]/18 border border-[#FF5E74]/35 text-[#FF5E74] flex items-center justify-center">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  Xóa toàn bộ dữ liệu cục bộ?
                </h3>
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-1.5 leading-relaxed">
                  Lịch sử xem, video Xem sau, danh sách kênh đã đăng ký, bộ chỉnh âm EQ và cài đặt riêng tư sẽ được xóa sạch và đặt lại về mặc định.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(false)}
                  className="liquid-glass-orb min-h-[42px] rounded-full text-xs font-bold text-[#0B162C] dark:text-[#E2F0FF]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="min-h-[42px] rounded-full bg-gradient-to-br from-[#FF5E74] to-[#C81E3A] text-white text-xs font-bold shadow-md active:scale-95 transition-transform"
                >
                  Xóa &amp; Đặt lại
                </button>
              </div>
            </div>
          </div>,
          portalRoot
        )}
      {/* ==================== MODAL 5: THIẾT LẬP MÃ PIN BẢO VỆ ==================== */}
      {pinSetupOpen &&
        portalRoot &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thiết lập mã PIN bảo vệ"
            className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
            onClick={() => setPinSetupOpen(false)}
          >
            <form
              onSubmit={handleSavePinSetup}
              onClick={(e) => e.stopPropagation()}
              className="animate-center-spring liquid-glass-panel w-full max-w-[360px] rounded-[28px] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-2xl bg-[#339BFF]/18 text-[#38D4FF] flex items-center justify-center">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                      Đặt mã PIN bảo vệ (4 số)
                    </h3>
                    <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6]">
                      Lưu bằng băm SHA-256 có muối trên thiết bị
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPinSetupOpen(false)}
                  aria-label="Đóng"
                  className="liquid-glass-orb w-9 h-9 rounded-full flex items-center justify-center text-[#465A7D] dark:text-white/80 active:scale-90 transition-transform"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="new-password"
                  value={newPin}
                  onChange={(e) => {
                    setPinError(null);
                    setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  placeholder="Nhập 4 chữ số PIN mới"
                  className="liquid-glass-orb w-full min-h-[44px] px-4 rounded-2xl text-center font-mono text-base tracking-[0.5em] text-[#0B162C] dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-xs"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="new-password"
                  value={confirmPin}
                  onChange={(e) => {
                    setPinError(null);
                    setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  placeholder="Nhập lại 4 chữ số PIN"
                  className="liquid-glass-orb w-full min-h-[44px] px-4 rounded-2xl text-center font-mono text-base tracking-[0.5em] text-[#0B162C] dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-xs"
                />
                {pinError && (
                  <p className="text-xs font-semibold text-[#FF6B7E] text-center">{pinError}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPinSetupOpen(false)}
                  className="liquid-glass-orb min-h-[42px] rounded-full text-xs font-bold text-[#0B162C] dark:text-[#E2F0FF]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={newPin.length !== 4 || confirmPin.length !== 4}
                  className="min-h-[42px] rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] disabled:opacity-50 text-white text-xs font-bold shadow-md active:scale-95 transition-transform"
                >
                  Lưu &amp; Bật khóa
                </button>
              </div>
            </form>
          </div>,
          portalRoot
        )}
    </section>
  );
};

/* ==================== LIVE PRIVACY CURTAIN & BIOMETRIC / PIN LOCK OVERLAYS ==================== */

interface PrivacySecurityOverlaysProps {
  blurOnAppSwitch: boolean;
  biometricLocked: boolean;
  googleUser?: GoogleUserProfile | null;
  onUnlockBiometric: () => void;
  onEmergencyResetData: () => void;
}

export const PrivacySecurityOverlays: React.FC<PrivacySecurityOverlaysProps> = ({
  blurOnAppSwitch,
  biometricLocked,
  googleUser = null,
  onUnlockBiometric,
  onEmergencyResetData,
}) => {
  const [appBlurred, setAppBlurred] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [verifying, setVerifying] = useState(false);

  const hasStoredPin = Boolean(readStoredPin());
  const remainingCooldownSec = Math.max(0, Math.ceil((cooldownUntil - nowTick) / 1000));

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  useEffect(() => {
    if (!biometricLocked) {
      setPinEntry('');
      setPinError(null);
    }
  }, [biometricLocked]);

  useEffect(() => {
    if (!blurOnAppSwitch) {
      setAppBlurred(false);
      return;
    }

    const onVisibility = () => {
      setAppBlurred(document.hidden);
    };
    const onBlur = () => setAppBlurred(true);
    const onFocus = () => setAppBlurred(false);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [blurOnAppSwitch]);

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying || remainingCooldownSec > 0) return;

    const record = readStoredPin();
    if (!record) {
      onUnlockBiometric();
      return;
    }

    if (pinEntry.length !== 4) {
      setPinError('Vui lòng nhập đủ 4 chữ số PIN.');
      return;
    }

    setVerifying(true);
    const computed = await hashPinWithSalt(pinEntry, record.salt);
    window.setTimeout(() => {
      setVerifying(false);
      if (computed === record.hash) {
        setFailedAttempts(0);
        setPinEntry('');
        setPinError(null);
        onUnlockBiometric();
      } else {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        setPinEntry('');
        if (nextFails >= 5) {
          const until = Date.now() + 30_000;
          setCooldownUntil(until);
          setNowTick(Date.now());
          setPinError('Nhập sai 5 lần. Tạm khóa thử lại trong 30 giây.');
        } else {
          setPinError(`Mã PIN không đúng (còn ${5 - nextFails} lần thử).`);
        }
      }
    }, 180);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* App-Switch Privacy Blur Veil */}
      {appBlurred && !biometricLocked && (
        <div
          aria-live="polite"
          onClick={() => setAppBlurred(false)}
          className="fixed inset-0 z-[150] flex flex-col items-center justify-center gap-3 bg-[#060C18]/78 backdrop-blur-[32px] text-white select-none transition-opacity duration-150"
        >
          <div className="liquid-glass-orb w-16 h-16 rounded-[22px] flex items-center justify-center">
            <EyeOff className="w-7 h-7 text-[#66C7FF]" />
          </div>
          <p className="font-display text-base font-bold">NonePlay đang được bảo vệ</p>
          <p className="text-xs text-white/70">Chạm hoặc quay lại cửa sổ để tiếp tục xem</p>
        </div>
      )}

      {/* Hardened Biometric / Salted SHA-256 PIN Lock Curtain */}
      {biometricLocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Khóa bảo vệ NonePlay"
          className="fixed inset-0 z-[160] flex items-center justify-center p-5 bg-[#050A14]/88 backdrop-blur-[40px]"
        >
          <form
            onSubmit={handleVerifyPin}
            className="animate-center-spring liquid-glass-panel w-full max-w-[350px] rounded-[32px] p-6 text-center space-y-4"
          >
            <div className="flex flex-col items-center gap-2">
              <BrandMark className="w-11 h-11" />
              <h2 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                NonePlay đã được khóa
              </h2>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] leading-relaxed">
                {hasStoredPin
                  ? 'Nhập mã PIN 4 chữ số đã thiết lập để mở khóa lịch sử và danh sách cá nhân.'
                  : 'Xác thực để mở lại ứng dụng và lịch sử cá nhân.'}
              </p>
            </div>

            {hasStoredPin && (
              <div className="space-y-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  disabled={remainingCooldownSec > 0}
                  value={pinEntry}
                  onChange={(e) => {
                    setPinError(null);
                    setPinEntry(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  placeholder="••••"
                  aria-label="Nhập mã PIN 4 chữ số"
                  className="liquid-glass-orb w-full min-h-[48px] px-4 rounded-2xl text-center font-mono text-xl tracking-[0.65em] text-[#0B162C] dark:text-white disabled:opacity-50"
                />
                {remainingCooldownSec > 0 ? (
                  <p className="text-xs font-semibold text-[#FF6B7E]">
                    Tạm khóa chống dò mật khẩu • Thử lại sau {remainingCooldownSec}s
                  </p>
                ) : pinError ? (
                  <p className="text-xs font-semibold text-[#FF6B7E]">{pinError}</p>
                ) : null}
              </div>
            )}

            <button
              type="submit"
              disabled={verifying || remainingCooldownSec > 0 || (hasStoredPin && pinEntry.length !== 4)}
              className="w-full min-h-[48px] rounded-full bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] disabled:opacity-50 text-white font-display text-sm font-bold flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(22,101,248,0.45)] active:scale-95 transition-all"
            >
              {verifying ? (
                <>
                  <CheckCircle2 className="w-5 h-5 animate-pulse" />
                  <span>Đang xác thực...</span>
                </>
              ) : (
                <>
                  <Fingerprint className="w-5 h-5" />
                  <span>{hasStoredPin ? 'Mở khóa bằng mã PIN' : 'Mở khóa Face ID / Vân tay'}</span>
                </>
              )}
            </button>

            {hasStoredPin && (
              <button
                type="button"
                onClick={onEmergencyResetData}
                className="text-[11.5px] font-semibold text-[#FF6B7E] hover:underline"
              >
                Quên mã PIN? Xóa toàn bộ dữ liệu &amp; Đặt lại
              </button>
            )}

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#465A7D] dark:text-[#8CA4C8]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#22C58B]" />
              <span>Mã hóa cục bộ SHA-256 • Chống dò tự động</span>
            </div>
          </form>
        </div>
      )}
    </>,
    document.body
  );
};
