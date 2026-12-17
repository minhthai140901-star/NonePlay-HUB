import React, { useEffect, useRef, useState } from 'react';
import { Home, Tv, UserCircle2, Plus, CirclePlus } from 'lucide-react';
import type { MainNavTab } from '../types/video';
import type { GoogleUserProfile } from '../lib/googleAuth';
import { BrandMark } from './BrandMark';
import { GoogleUserAvatar } from './GoogleAccountCard';

interface FloatingGlassDockProps {
  activeNav: MainNavTab;
  onSelectNav: (tab: MainNavTab) => void;
  onOpenAdd: () => void;
  googleUser?: GoogleUserProfile | null;
}

const DESKTOP_NAV_ITEMS: {
  id: MainNavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'subscriptions', label: 'Đăng ký', icon: Tv },
  { id: 'you', label: 'Bạn', icon: UserCircle2 },
];

const ACTIVE_SLOT_INDEX: Record<MainNavTab, number> = {
  home: 0,
  subscriptions: 1,
  you: 3,
};

/**
 * Unified iOS 26 Liquid Glass Icon-Only Floating Capsule Bottom Dock:
 * 4 balanced 23–24px icons: [Home] [Subscriptions] [⊕] [Avatar N / Google Avatar]
 * Single continuous frosted glass bar with one elastic sliding active droplet pill.
 */
export const FloatingGlassDock: React.FC<FloatingGlassDockProps> = ({
  activeNav,
  onSelectNav,
  onOpenAdd,
  googleUser = null,
}) => {
  const activeSlot = ACTIVE_SLOT_INDEX[activeNav];
  const prevSlotRef = useRef(activeSlot);
  const [stretching, setStretching] = useState(false);
  const capsuleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prevSlotRef.current !== activeSlot) {
      prevSlotRef.current = activeSlot;
      setStretching(true);
      const timer = window.setTimeout(() => setStretching(false), 185);
      return () => window.clearTimeout(timer);
    }
  }, [activeSlot]);

  const updatePointerGlint = (clientX: number, clientY: number, visible: boolean) => {
    const el = capsuleRef.current;
    if (!el) return;
    if (!visible) {
      el.style.setProperty('--glint-opacity', '0');
      return;
    }
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
    el.style.setProperty('--mx', `${x.toFixed(1)}px`);
    el.style.setProperty('--my', `${y.toFixed(1)}px`);
    el.style.setProperty('--glint-opacity', '1');
  };

  return (
    <nav
      aria-label="Điều hướng chính NonePlay"
      className="lg:hidden fixed inset-x-3 sm:inset-x-4 z-40 flex justify-center pointer-events-none"
      style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <div
        ref={capsuleRef}
        onPointerMove={(e) => updatePointerGlint(e.clientX, e.clientY, true)}
        onPointerDown={(e) => updatePointerGlint(e.clientX, e.clientY, true)}
        onPointerLeave={() => updatePointerGlint(0, 0, false)}
        onPointerCancel={() => updatePointerGlint(0, 0, false)}
        className="pointer-events-auto liquid-glass w-full max-w-[min(344px,calc(100vw-28px))] h-[52px] sm:h-[56px] px-1.5 py-1.5 rounded-full"
      >
        <div className="relative z-10 grid grid-cols-4 h-full w-full items-center">
          {/* Single Spring-Sliding Elastic Liquid Glass Active Droplet */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/4 px-0.5 will-change-transform"
            style={{
              transform: `translate3d(${activeSlot * 100}%, 0, 0)`,
              transition: 'transform 400ms cubic-bezier(0.28, 1.36, 0.36, 1)',
            }}
          >
            <div
              className={`liquid-glass-pill w-full h-full rounded-full ${
                stretching ? 'liquid-droplet-stretch' : ''
              }`}
            />
          </div>

          {/* Slot 0: Trang chủ */}
          <button
            type="button"
            onClick={() => onSelectNav('home')}
            aria-label="Trang chủ"
            title="Trang chủ"
            aria-current={activeNav === 'home' ? 'page' : undefined}
            className={`relative z-10 h-full min-h-[42px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF] ${
              activeNav === 'home'
                ? 'text-[#145CF0] dark:text-white'
                : 'text-[#283B5E] dark:text-white/75 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            <Home
              className={`w-[22px] h-[22px] transition-transform duration-200 ${
                activeNav === 'home' ? 'scale-105 fill-current stroke-[2.1]' : 'stroke-[1.9]'
              }`}
            />
          </button>

          {/* Slot 1: Đăng ký */}
          <button
            type="button"
            onClick={() => onSelectNav('subscriptions')}
            aria-label="Đăng ký"
            title="Đăng ký"
            aria-current={activeNav === 'subscriptions' ? 'page' : undefined}
            className={`relative z-10 h-full min-h-[42px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF] ${
              activeNav === 'subscriptions'
                ? 'text-[#145CF0] dark:text-white'
                : 'text-[#283B5E] dark:text-white/75 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            <Tv
              className={`w-[22px] h-[22px] transition-transform duration-200 ${
                activeNav === 'subscriptions' ? 'scale-105 stroke-[2.3]' : 'stroke-[1.9]'
              }`}
            />
          </button>

          {/* Slot 2: Mở từ đường dẫn YouTube */}
          <button
            type="button"
            onClick={onOpenAdd}
            aria-label="Mở từ đường dẫn YouTube"
            title="Mở từ đường dẫn YouTube"
            className="relative z-10 h-full min-h-[42px] rounded-full text-[#283B5E] dark:text-white/80 hover:text-[#0B162C] dark:hover:text-white flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF]"
          >
            <CirclePlus className="w-[23px] h-[23px] stroke-[1.85]" />
          </button>

          {/* Slot 3: Bạn (Compact 24px Google Avatar or Cobalt 'N' Avatar matched to 22-23px icon baseline) */}
          <button
            type="button"
            onClick={() => onSelectNav('you')}
            aria-label={googleUser?.displayName ? `Bạn (${googleUser.displayName})` : 'Bạn'}
            title={googleUser?.displayName || 'Bạn'}
            aria-current={activeNav === 'you' ? 'page' : undefined}
            className="relative z-10 h-full min-h-[42px] rounded-full flex items-center justify-center transition-transform duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF]"
          >
            <GoogleUserAvatar
              user={googleUser}
              size="xs"
              className={`transition-all duration-200 ${
                activeNav === 'you'
                  ? 'ring-[1.75px] ring-white scale-105 shadow-[0_0_10px_rgba(56,212,255,0.5)]'
                  : 'ring-1 ring-white/40 opacity-95'
              }`}
            />
          </button>
        </div>
      </div>
    </nav>
  );
};

/**
 * Desktop NavigationRail mirroring PurePlayApp.kt (useNavigationRail = maxWidth >= 700.dp)
 */
export const DesktopNavigationRail: React.FC<FloatingGlassDockProps> = ({
  activeNav,
  onSelectNav,
  onOpenAdd,
  googleUser = null,
}) => {
  return (
    <aside
      aria-label="Thanh điều hướng bên trái"
      className="hidden lg:flex flex-col items-center w-[84px] xl:w-[88px] shrink-0 sticky top-0 h-[100dvh] py-5 px-2 liquid-glass-bar border-r border-white/45 dark:border-white/12 z-30"
    >
      <div className="mb-6 select-none" aria-hidden="true">
        <BrandMark className="w-11 h-11" />
      </div>

      <div className="flex flex-col items-center gap-3 w-full flex-1">
        {DESKTOP_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isSelected = activeNav === item.id;
          const showGoogleAvatar = item.id === 'you' && Boolean(googleUser);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNav(item.id)}
              aria-current={isSelected ? 'page' : undefined}
              className="w-full py-1.5 flex flex-col items-center justify-center gap-1.5 group focus-visible:outline-none"
            >
              <div
                className={`w-11 h-11 rounded-[15px] flex items-center justify-center transition-all duration-200 ease-spring-bounce ${
                  isSelected
                    ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white border border-white/60 shadow-[0_4px_14px_rgba(22,101,248,0.45)] scale-105'
                    : 'liquid-glass-orb text-[#145CF0] dark:text-[#D9ECFF] group-hover:scale-105'
                }`}
              >
                {showGoogleAvatar ? (
                  <GoogleUserAvatar
                    user={googleUser}
                    size="xs"
                    className="w-7 h-7 ring-1 ring-white/70"
                  />
                ) : (
                  <Icon className="w-5 h-5" />
                )}
              </div>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  isSelected
                    ? 'text-[#145CF0] dark:text-[#3B95FF]'
                    : 'text-[#465A7D] dark:text-[#9EB5D6]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenAdd}
        aria-label="Dán đường dẫn YouTube"
        title="Dán đường dẫn YouTube"
        className="w-11 h-11 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white border border-white/50 shadow-lg flex items-center justify-center hover:brightness-110 active:scale-95 transition-all"
      >
        <Plus className="w-5 h-5" />
      </button>
    </aside>
  );
};
