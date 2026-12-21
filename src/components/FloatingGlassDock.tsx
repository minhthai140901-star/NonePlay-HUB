import React, { useEffect, useRef, useState } from 'react';
import { Home, Tv, UserCircle2, Plus, CirclePlus } from 'lucide-react';
import type { MainNavTab } from '../types/video';
import type { GoogleUserProfile } from '../lib/googleAuth';
import { BrandMark } from './BrandMark';
import { GoogleUserAvatar } from './GoogleAccountCard';

/**
 * Clean YouTube-Shorts inspired vertical play-frame icon matching Lucide stroke geometry.
 */
export const ShortsIcon: React.FC<{ className?: string; filled?: boolean }> = ({
  className = 'w-[22px] h-[22px]',
  filled = false,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M14.8 3.2c1.65-.92 3.7.27 3.7 2.16v2.16c0 .84-.45 1.62-1.18 2.04l-1.22.7 1.22.7c1.65.94 1.65 3.33 0 4.27l-5.74 3.28c-1.65.94-3.7-.25-3.7-2.14v-2.16c0-.84.45-1.62 1.18-2.04l1.22-.7-1.22-.7c-1.65-.94-1.65-3.33 0-4.27l5.74-3.3Z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? '1.6' : '1.9'}
      strokeLinejoin="round"
    />
    <path
      d="M10.4 9.5L15 12l-4.6 2.5V9.5Z"
      fill={filled ? '#0A2558' : 'currentColor'}
    />
  </svg>
);

interface FloatingGlassDockProps {
  activeNav: MainNavTab;
  onSelectNav: (tab: MainNavTab) => void;
  onOpenAdd: () => void;
  googleUser?: GoogleUserProfile | null;
  hideShorts?: boolean;
}

/**
 * Unified iOS 26 Liquid Glass Icon-Only Floating Capsule Bottom Dock:
 * 5 balanced icons when Shorts is enabled: [Home] [Shorts] [⊕] [Subscriptions] [Avatar]
 * 4 balanced icons when Shorts is hidden:  [Home] [Subscriptions] [⊕] [Avatar]
 * Single continuous frosted glass bar with one elastic sliding active droplet pill.
 */
export const FloatingGlassDock: React.FC<FloatingGlassDockProps> = ({
  activeNav,
  onSelectNav,
  onOpenAdd,
  googleUser = null,
  hideShorts = false,
}) => {
  const activeSlot = hideShorts
    ? activeNav === 'home'
      ? 0
      : activeNav === 'subscriptions'
        ? 1
        : 3
    : activeNav === 'home'
      ? 0
      : activeNav === 'shorts'
        ? 1
        : activeNav === 'subscriptions'
          ? 3
          : 4;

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
    <>
      <div
        aria-hidden="true"
        className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 h-[84px] z-30 bg-gradient-to-t from-[#EFF5FE]/95 via-[#EFF5FE]/55 to-transparent dark:from-[#070B14]/95 dark:via-[#070B14]/55 dark:to-transparent"
      />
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
        className={`pointer-events-auto liquid-glass w-full h-[52px] sm:h-[56px] px-1.5 py-1.5 rounded-full ${
          hideShorts
            ? 'max-w-[min(344px,calc(100vw-28px))]'
            : 'max-w-[min(388px,calc(100vw-24px))]'
        }`}
      >
        <div
          className={`relative z-10 grid h-full w-full items-center ${
            hideShorts ? 'grid-cols-4' : 'grid-cols-5'
          }`}
        >
          {/* Single Spring-Sliding Elastic Liquid Glass Active Droplet */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 px-0.5 will-change-transform ${
              hideShorts ? 'w-1/4' : 'w-1/5'
            }`}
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

          {/* Slot 1 (optional): Shorts */}
          {!hideShorts && (
            <button
              type="button"
              onClick={() => onSelectNav('shorts')}
              aria-label="Shorts"
              title="Shorts"
              aria-current={activeNav === 'shorts' ? 'page' : undefined}
              className={`relative z-10 h-full min-h-[42px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF] ${
                activeNav === 'shorts'
                  ? 'text-[#145CF0] dark:text-white'
                  : 'text-[#283B5E] dark:text-white/75 hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              <ShortsIcon
                filled={activeNav === 'shorts'}
                className={`w-[22px] h-[22px] transition-transform duration-200 ${
                  activeNav === 'shorts' ? 'scale-105' : ''
                }`}
              />
            </button>
          )}

          {/* Center Slot: Mở từ đường dẫn YouTube (when 5 slots, centered like YouTube mobile!) */}
          {!hideShorts && (
            <button
              type="button"
              onClick={onOpenAdd}
              aria-label="Mở từ đường dẫn YouTube"
              title="Mở từ đường dẫn YouTube"
              className="relative z-10 h-full min-h-[42px] rounded-full text-[#283B5E] dark:text-white/80 hover:text-[#0B162C] dark:hover:text-white flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF]"
            >
              <CirclePlus className="w-[23px] h-[23px] stroke-[1.85]" />
            </button>
          )}

          {/* Đăng ký */}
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

          {/* When 4 slots, keep Add button right before Avatar */}
          {hideShorts && (
            <button
              type="button"
              onClick={onOpenAdd}
              aria-label="Mở từ đường dẫn YouTube"
              title="Mở từ đường dẫn YouTube"
              className="relative z-10 h-full min-h-[42px] rounded-full text-[#283B5E] dark:text-white/80 hover:text-[#0B162C] dark:hover:text-white flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF]"
            >
              <CirclePlus className="w-[23px] h-[23px] stroke-[1.85]" />
            </button>
          )}

          {/* Last Slot: Bạn (Compact 24px Google Avatar or Cobalt 'N' Avatar) */}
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
    </>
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
  hideShorts = false,
}) => {
  const navItems: {
    id: MainNavTab;
    label: string;
    renderIcon: (selected: boolean) => React.ReactNode;
  }[] = [
    {
      id: 'home',
      label: 'Trang chủ',
      renderIcon: () => <Home className="w-5 h-5" />,
    },
    ...(hideShorts
      ? []
      : [
          {
            id: 'shorts' as const,
            label: 'Shorts',
            renderIcon: (selected: boolean) => (
              <ShortsIcon filled={selected} className="w-5 h-5" />
            ),
          },
        ]),
    {
      id: 'subscriptions',
      label: 'Đăng ký',
      renderIcon: () => <Tv className="w-5 h-5" />,
    },
    {
      id: 'you',
      label: 'Bạn',
      renderIcon: () =>
        googleUser ? (
          <GoogleUserAvatar
            user={googleUser}
            size="xs"
            className="w-7 h-7 ring-1 ring-white/70"
          />
        ) : (
          <UserCircle2 className="w-5 h-5" />
        ),
    },
  ];

  return (
    <aside
      aria-label="Thanh điều hướng bên trái"
      className="hidden lg:flex flex-col items-center w-[84px] xl:w-[88px] shrink-0 sticky top-0 h-[100dvh] py-5 px-2 liquid-glass-bar border-r border-white/45 dark:border-white/12 z-30"
    >
      <div className="mb-6 select-none" aria-hidden="true">
        <BrandMark className="w-11 h-11" />
      </div>

      <div className="flex flex-col items-center gap-3 w-full flex-1">
        {navItems.map((item) => {
          const isSelected = activeNav === item.id;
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
                {item.renderIcon(isSelected)}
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
