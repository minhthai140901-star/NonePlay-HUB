import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  AlertCircle,
  Loader2,
  UserCircle2,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import type { GoogleUserProfile } from '../lib/googleAuth';

export const GoogleLogoMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className}
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      fill="#EA4335"
    />
  </svg>
);

export const GoogleUserAvatar: React.FC<{
  user: GoogleUserProfile | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ user, size = 'sm', className = '' }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [user?.photoURL]);

  const sizeClass =
    size === 'xs'
      ? 'w-[24px] h-[24px] text-[11px]'
      : size === 'sm'
        ? 'w-9 h-9 text-sm'
        : size === 'md'
          ? 'w-11 h-11 sm:w-12 sm:h-12 text-lg'
          : 'w-14 h-14 text-xl';

  if (user?.photoURL && !imgError) {
    return (
      <img
        src={user.photoURL}
        alt={user.displayName || user.email || 'Tài khoản Google'}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-[#0D1A33] ${className}`}
      />
    );
  }

  const initial = (user?.displayName || user?.email || 'N').trim().charAt(0).toUpperCase() || 'N';
  return (
    <span
      className={`${sizeClass} rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white font-display font-bold leading-none flex items-center justify-center shrink-0 ${className}`}
    >
      {initial}
    </span>
  );
};

interface GoogleSignInButtonProps {
  busy: boolean;
  onClick: () => void;
  label?: string;
  compact?: boolean;
  className?: string;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  busy,
  onClick,
  label = 'Đăng nhập bằng Google',
  compact = false,
  className = '',
}) => (
  <button
    type="button"
    disabled={busy}
    onClick={onClick}
    className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all active:scale-[0.98] disabled:opacity-65 disabled:cursor-not-allowed bg-white text-[#1F1F1F] border border-[#DADCE0] hover:bg-[#F8FAFF] hover:border-[#C6D5F0] shadow-[0_2px_10px_rgba(11,22,44,0.16)] ${
      compact ? 'min-h-[36px] px-3 text-xs' : 'min-h-[42px] px-4 text-[13px]'
    } ${className}`}
  >
    {busy ? (
      <Loader2 className="w-4 h-4 animate-spin text-[#1A73E8] shrink-0" />
    ) : (
      <GoogleLogoMark className="w-4 h-4 shrink-0" />
    )}
    <span className="whitespace-nowrap">{busy ? 'Đang xác thực...' : label}</span>
  </button>
);

interface HeaderGoogleAccountControlProps {
  user: GoogleUserProfile | null;
  authLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  activeYouTab: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenYouTab: () => void;
  onClearError: () => void;
}

export const HeaderGoogleAccountControl: React.FC<HeaderGoogleAccountControlProps> = ({
  user,
  authLoading,
  authBusy,
  authError,
  activeYouTab,
  onSignIn,
  onSignOut,
  onOpenYouTab,
  onClearError,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      {!user && !authLoading && (
        <button
          type="button"
          disabled={authBusy}
          onClick={onSignIn}
          aria-label="Đăng nhập bằng Google"
          title="Đăng nhập bằng Google"
          className="hidden sm:inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-white/95 dark:bg-white text-[#1F1F1F] border border-[#DADCE0] hover:brightness-95 text-xs font-semibold shadow-sm active:scale-95 transition-all disabled:opacity-65"
        >
          {authBusy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1A73E8]" />
          ) : (
            <GoogleLogoMark className="w-3.5 h-3.5" />
          )}
          <span>Đăng nhập</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onClearError();
          setMenuOpen((prev) => !prev);
        }}
        aria-label={user ? `Tài khoản Google: ${user.displayName || user.email}` : 'Tài khoản & Đăng nhập Google'}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className={`relative rounded-full p-0 border-2 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38D4FF] ${
          activeYouTab || menuOpen
            ? 'border-[#38D4FF] shadow-[0_0_12px_rgba(56,212,255,0.55)]'
            : 'border-white/50'
        }`}
      >
        <GoogleUserAvatar user={user} size="sm" />
        {user && (
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center shadow ring-1 ring-black/15"
          >
            <GoogleLogoMark className="w-2.5 h-2.5" />
          </span>
        )}
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+10px)] w-[min(300px,calc(100vw-24px))] liquid-glass rounded-2xl p-3.5 shadow-[0_18px_48px_rgba(6,14,32,0.55)] border border-white/55 dark:border-white/15 z-50 space-y-3"
        >
          {user ? (
            <>
              <div className="flex items-center gap-3 pb-2.5 border-b border-white/30 dark:border-white/10">
                <GoogleUserAvatar
                  user={user}
                  size="md"
                  className="ring-2 ring-[#38D4FF]/60 shadow-md"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                    {user.displayName || 'Người dùng Google'}
                  </p>
                  <p className="text-[11.5px] text-[#465A7D] dark:text-[#9EB5D6] truncate">
                    {user.email}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>Đã xác thực Google</span>
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenYouTab();
                  }}
                  className="w-full min-h-[38px] px-3 rounded-xl liquid-glass-orb text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center justify-between hover:brightness-110 active:scale-[0.99] transition-all"
                >
                  <span className="flex items-center gap-2">
                    <UserCircle2 className="w-4 h-4 text-[#38D4FF]" />
                    <span>Không gian của bạn</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={authBusy}
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#FFE4E8]/80 dark:bg-[#4A1522]/70 border border-[#FF6B7A]/35 text-[#8A102B] dark:text-[#FF8D9A] text-xs font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-60"
                >
                  {authBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  <span>Đăng xuất Google</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  Đăng nhập NonePlay
                </p>
                <p className="text-[11.5px] text-[#465A7D] dark:text-[#9EB5D6] leading-relaxed">
                  Xác thực tài khoản Google để cá nhân hóa hồ sơ trên NonePlay. Bạn vẫn có thể xem tự do mà không cần đăng nhập.
                </p>
              </div>

              <GoogleSignInButton
                busy={authBusy}
                onClick={onSignIn}
                className="w-full"
              />

              {authError && (
                <div className="rounded-xl bg-[#FFE4E8]/85 dark:bg-[#4A1522]/70 border border-[#FF6B7A]/35 px-2.5 py-2 text-[11px] text-[#8A102B] dark:text-[#FF9AA6] flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenYouTab();
                }}
                className="w-full min-h-[36px] px-3 rounded-xl liquid-glass-orb text-xs font-semibold text-[#145CF0] dark:text-[#7FD9FF] flex items-center justify-between hover:brightness-110 transition-all"
              >
                <span>Mở không gian Bạn & Cài đặt</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface GoogleAccountBannerProps {
  user: GoogleUserProfile | null;
  authLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  savedCount: number;
  historyCount: number;
  onSignIn: () => void;
  onSignOut: () => void;
  actionsSlot: React.ReactNode;
}

export const GoogleAccountBanner: React.FC<GoogleAccountBannerProps> = ({
  user,
  authLoading,
  authBusy,
  authError,
  savedCount,
  historyCount,
  onSignIn,
  onSignOut,
  actionsSlot,
}) => {
  return (
    <div className="liquid-glass-surface rounded-2xl p-3.5 sm:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="relative shrink-0">
            <GoogleUserAvatar
              user={user}
              size="md"
              className="border border-white/50 shadow-md"
            />
            {user && (
              <span
                title="Đã xác thực Google"
                className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white flex items-center justify-center shadow ring-1 ring-black/15"
              >
                <GoogleLogoMark className="w-2.5 h-2.5" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="font-display text-[15px] sm:text-base font-bold text-[#0B162C] dark:text-[#F2F7FF] leading-snug truncate">
                {user?.displayName || 'Không gian NonePlay của bạn'}
              </h1>
              {user && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>Google</span>
                </span>
              )}
            </div>
            {user?.email ? (
              <p className="text-xs text-[#145CF0] dark:text-[#7FD9FF] font-medium truncate mt-0.5">
                {user.email}
              </p>
            ) : null}
            <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5">
              {savedCount} video xem sau • {historyCount} video lịch sử • Chặn quảng cáo đang bật
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">{actionsSlot}</div>
      </div>

      {/* Google OAuth Sign-In / Sign-Out Footer Strip */}
      <div className="pt-3 border-t border-white/35 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
        {authLoading ? (
          <div className="flex items-center gap-2 text-xs text-[#465A7D] dark:text-[#9EB5D6]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38D4FF]" />
            <span>Đang kiểm tra phiên đăng nhập Google...</span>
          </div>
        ) : user ? (
          <>
            <div className="flex items-center gap-2 text-xs text-[#465A7D] dark:text-[#9EB5D6] min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="truncate">
                Đang đăng nhập bằng tài khoản Google • Phiên xác thực an toàn
              </span>
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignOut}
              className="min-h-[36px] px-3.5 rounded-full bg-[#FFE4E8]/80 dark:bg-[#4A1522]/75 border border-[#FF6B7A]/35 text-[#8A102B] dark:text-[#FF8D9A] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-all disabled:opacity-60"
            >
              {authBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogOut className="w-3.5 h-3.5" />
              )}
              <span>Đăng xuất</span>
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                Tài khoản Google
              </p>
              <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] mt-0.5">
                Xác thực trực tiếp qua Google • Chỉ sử dụng tên, email và ảnh đại diện của bạn.
              </p>
            </div>
            <GoogleSignInButton busy={authBusy} onClick={onSignIn} />
          </>
        )}
      </div>

      {authError && (
        <div
          role="alert"
          className="rounded-xl bg-[#FFE4E8]/85 dark:bg-[#4A1522]/75 border border-[#FF6B7A]/35 px-3 py-2 text-xs text-[#8A102B] dark:text-[#FF9AA6] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{authError}</span>
        </div>
      )}
    </div>
  );
};
