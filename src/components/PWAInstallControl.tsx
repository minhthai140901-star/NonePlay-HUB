import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  onInstallNative: () => Promise<void>;
  onNotify?: (message: string) => void;
}

const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  open,
  onClose,
  isInstallable,
  isIOS,
  onInstallNative,
  onNotify,
}) => {
  const [platformTab, setPlatformTab] = useState<'android' | 'ios'>(isIOS ? 'ios' : 'android');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setPlatformTab(isIOS ? 'ios' : 'android');
    }
  }, [open, isIOS]);

  if (!open) return null;

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      onNotify?.('Đã sao chép liên kết NonePlay để mở bằng Chrome trên điện thoại');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify?.('Hãy sao chép liên kết trên thanh địa chỉ trình duyệt');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
    >
      <div
        className="w-full max-w-md rounded-[26px] liquid-glass-sheet border border-white/25 dark:border-white/15 p-5 shadow-[0_24px_70px_rgba(4,12,32,0.55)] text-[#0B162C] dark:text-[#F2F7FF]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="NonePlay"
              className="w-12 h-12 rounded-[14px] shadow-[0_8px_22px_rgba(22,101,248,0.4)] ring-1 ring-white/30 shrink-0"
            />
            <div>
              <h3
                id="pwa-install-title"
                className="font-display text-[17px] font-bold leading-tight"
              >
                Cài đặt NonePlay lên điện thoại
              </h3>
              <p className="text-[12px] text-[#4E6488] dark:text-[#9AB4D6] mt-0.5">
                Chạy toàn màn hình, mở nhanh từ màn hình chính như app gốc
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn cài đặt"
            className="w-10 h-10 rounded-full liquid-glass-orb flex items-center justify-center text-[#3D5275] dark:text-white/80 hover:brightness-110 active:scale-95 transition-transform shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* One-tap native Android / Chrome install CTA when ready */}
        {isInstallable && (
          <button
            type="button"
            onClick={onInstallNative}
            className="mt-4 w-full min-h-[44px] py-2.5 px-4 rounded-full bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[inset_0_1px_0.6px_rgba(255,255,255,0.5),0_10px_24px_rgba(22,101,248,0.45)] active:scale-[0.98] transition"
          >
            <Download className="w-4 h-4" />
            Cài đặt NonePlay ngay
          </button>
        )}

        {/* Platform Switcher */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 p-1 rounded-full bg-black/5 dark:bg-white/[0.06] border border-white/40 dark:border-white/10">
          <button
            type="button"
            onClick={() => setPlatformTab('android')}
            className={`min-h-[38px] px-3 rounded-full text-xs font-semibold transition ${
              platformTab === 'android'
                ? 'bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-[0_4px_12px_rgba(22,101,248,0.35)]'
                : 'text-[#4E6488] dark:text-[#9AB4D6] hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            Android (Chrome)
          </button>
          <button
            type="button"
            onClick={() => setPlatformTab('ios')}
            className={`min-h-[38px] px-3 rounded-full text-xs font-semibold transition ${
              platformTab === 'ios'
                ? 'bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-[0_4px_12px_rgba(22,101,248,0.35)]'
                : 'text-[#4E6488] dark:text-[#9AB4D6] hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            iPhone / iPad (Safari)
          </button>
        </div>

        {/* Step-by-step instructions */}
        {platformTab === 'android' ? (
          <ol className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#223556] dark:text-[#D9E6FA]">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#1665F8]/15 dark:bg-[#339BFF]/20 text-[#145CF0] dark:text-[#7CC4FF] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Mở đường dẫn <strong>NonePlay</strong> bằng trình duyệt{' '}
                <strong>Google Chrome</strong> trên điện thoại Android.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#1665F8]/15 dark:bg-[#339BFF]/20 text-[#145CF0] dark:text-[#7CC4FF] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Nhấn nút <strong>Cài đặt</strong> trên thanh tiêu đề NonePlay, hoặc chạm biểu tượng{' '}
                <MoreVertical className="inline w-3.5 h-3.5 -mt-0.5 text-[#339BFF]" /> ở góc trên
                phải Chrome.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#1665F8]/15 dark:bg-[#339BFF]/20 text-[#145CF0] dark:text-[#7CC4FF] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Chọn <strong>Cài đặt ứng dụng</strong> (hoặc{' '}
                <strong>Thêm vào màn hình chính</strong>) rồi xác nhận để đặt biểu tượng NonePlay ra
                màn hình chính.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#223556] dark:text-[#D9E6FA]">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#1665F8]/15 dark:bg-[#339BFF]/20 text-[#145CF0] dark:text-[#7CC4FF] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Mở <strong>NonePlay</strong> bằng trình duyệt <strong>Safari</strong> trên iPhone
                hoặc iPad.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#1665F8]/15 dark:bg-[#339BFF]/20 text-[#145CF0] dark:text-[#7CC4FF] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Chạm nút <strong>Chia sẻ</strong>{' '}
                <Share className="inline w-3.5 h-3.5 -mt-0.5 text-[#339BFF]" /> ở thanh công cụ phía
                dưới.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#1665F8]/15 dark:bg-[#339BFF]/20 text-[#145CF0] dark:text-[#7CC4FF] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Cuộn xuống chọn <strong>Thêm vào MH chính</strong> rồi nhấn <strong>Thêm</strong>.
              </span>
            </li>
          </ol>
        )}

        {/* Copy link bar so desktop/iframe users can easily open on Android Chrome */}
        {appUrl && (
          <div className="mt-4 flex items-center gap-2 rounded-full bg-black/5 dark:bg-white/[0.06] border border-white/40 dark:border-white/10 p-1.5 pl-3.5">
            <span className="text-[11px] font-mono text-[#4E6488] dark:text-[#9AB4D6] truncate flex-1 select-all">
              {appUrl}
            </span>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="shrink-0 inline-flex items-center gap-1.5 min-h-[36px] rounded-full px-3.5 text-xs font-semibold liquid-glass-orb text-[#145CF0] dark:text-[#7CC4FF] hover:brightness-110 active:scale-95 transition"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Đã chép' : 'Chép link'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Compact Liquid Glass install trigger mounted in the top NonePlay App Bar.
 * Auto-hides whenever NonePlay is already launched in standalone PWA mode.
 */
export const PWAInstallHeaderButton: React.FC<{
  onNotify?: (message: string) => void;
}> = ({ onNotify }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled || (!isInstallable && !(isIOS && !isInIframe))) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        onNotify?.('Đang cài đặt NonePlay lên màn hình chính...');
        setGuideOpen(false);
        return;
      }
      if (result === 'dismissed') {
        return;
      }
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        aria-label="Cài đặt ứng dụng NonePlay lên điện thoại"
        title="Cài đặt NonePlay lên điện thoại"
        className={`relative inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full shrink-0 text-xs font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B95FF] ${
          isInstallable
            ? 'bg-gradient-to-br from-[#339BFF]/95 via-[#1665F8]/95 to-[#0A39D6]/95 text-white border border-white/55 shadow-[inset_0_1px_0.6px_rgba(255,255,255,0.6),0_4px_14px_rgba(22,101,248,0.42)]'
            : 'liquid-glass-orb text-[#145CF0] dark:text-[#86C7FF] hover:brightness-110'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Cài app</span>
      </button>

      <PWAInstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onInstallNative={async () => {
          const res = await install();
          if (res === 'accepted') {
            onNotify?.('Đang cài đặt NonePlay lên màn hình chính...');
            setGuideOpen(false);
          }
        }}
        onNotify={onNotify}
      />
    </>
  );
};

/**
 * Prominent install card inside the "Bạn" (You / Settings) screen for Android & iOS installation.
 * Auto-hides once NonePlay is already running as an installed standalone app.
 */
export const PWAInstallSettingsCard: React.FC<{
  onNotify?: (message: string) => void;
}> = ({ onNotify }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        onNotify?.('Đang cài đặt NonePlay lên màn hình chính...');
        return;
      }
      if (result === 'dismissed') return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <div className="liquid-glass-card rounded-[24px] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-[14px] overflow-hidden shrink-0 ring-1 ring-white/30 shadow-[0_6px_18px_rgba(22,101,248,0.32)]">
            <img
              src="/pwa-192x192.png"
              alt="Biểu tượng ứng dụng NonePlay"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#339BFF] shrink-0" />
              <p className="text-[14px] font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                Cài NonePlay lên Android
              </p>
            </div>
            <p className="text-[12px] text-[#4E6488] dark:text-[#9AB4D6] truncate mt-0.5">
              Mở toàn màn hình không thanh địa chỉ trình duyệt
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAction}
          className="shrink-0 inline-flex items-center gap-1.5 min-h-[40px] rounded-full px-4 text-xs font-semibold bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white shadow-[inset_0_1px_0.6px_rgba(255,255,255,0.5),0_6px_16px_rgba(22,101,248,0.38)] active:scale-95 transition"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isInstallable ? 'Cài ngay' : 'Cài đặt'}</span>
        </button>
      </div>

      <PWAInstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onInstallNative={async () => {
          const res = await install();
          if (res === 'accepted') {
            onNotify?.('Đang cài đặt NonePlay lên màn hình chính...');
            setGuideOpen(false);
          }
        }}
        onNotify={onNotify}
      />
    </>
  );
};

/**
 * Non-intrusive offline connectivity badge shown only when the device loses internet connection.
 */
export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-24 lg:bottom-5 left-4 z-[75] flex items-center gap-2 rounded-full liquid-glass-hud px-3.5 py-2 text-xs font-semibold text-white border border-amber-400/40 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span>Đang ngoại tuyến — Hiển thị dữ liệu đã lưu</span>
    </div>
  );
};
