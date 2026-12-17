import React, { useEffect, useRef, useState } from 'react';
import { Home, Tv, Globe, UserCircle2, Plus } from 'lucide-react';
import type { MainNavTab } from '../types/video';
import { BrandMark } from './BrandMark';

interface FloatingGlassDockProps {
  activeNav: MainNavTab;
  onSelectNav: (tab: MainNavTab) => void;
  onOpenAdd: () => void;
}

const DESKTOP_NAV_ITEMS: {
  id: MainNavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'subscriptions', label: 'Đăng ký', icon: Tv },
  { id: 'web', label: 'Trình duyệt', icon: Globe },
  { id: 'you', label: 'Bạn', icon: UserCircle2 },
];

const ACTIVE_SLOT_INDEX: Record<MainNavTab, number> = {
  home: 0,
  subscriptions: 1,
  web: 3,
  you: 4,
};

/**
 * Ultra-slim iOS 26 Liquid Glass Icon-Only Floating Capsule Bottom Dock:
 * 5 icons: [Home] [Subscriptions] [ + ] [Browser] [Avatar N]
 * Features:
 * - True curved-mirror optical refraction + deep frosted blur
 * - Live pointer/touch specular mirror reflection (--mx, --my)
 * - Elastic liquid-mercury droplet stretch when gliding between tabs
 */
export const FloatingGlassDock: React.FC<FloatingGlassDockProps> = ({
  activeNav,
  onSelectNav,
  onOpenAdd,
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
      className="lg:hidden fixed bottom-3 left-3.5 right-3.5 z-40 flex justify-center pointer-events-none"
    >
      <div
        ref={capsuleRef}
        onPointerMove={(e) => updatePointerGlint(e.clientX, e.clientY, true)}
        onPointerDown={(e) => updatePointerGlint(e.clientX, e.clientY, true)}
        onPointerLeave={() => updatePointerGlint(0, 0, false)}
        onPointerCancel={() => updatePointerGlint(0, 0, false)}
        className="pointer-events-auto liquid-glass w-full max-w-[400px] h-[56px] px-1.5 py-1.5 rounded-full"
      >
        <div className="relative z-10 grid grid-cols-5 h-full w-full items-center">
          {/* Spring-sliding Elastic Liquid Glass Droplet Lens */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/5 px-0.5 will-change-transform"
            style={{
              transform: `translate3d(${activeSlot * 100}%, 0, 0)`,
              transition: 'transform 410ms cubic-bezier(0.28, 1.38, 0.36, 1)',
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
            className={`relative z-10 h-full min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF] ${
              activeNav === 'home'
                ? 'text-[#145CF0] dark:text-white'
                : 'text-[#283B5E] dark:text-white/75 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            <Home
              className={`w-[23px] h-[23px] transition-transform duration-200 ${
                activeNav === 'home' ? 'scale-105 fill-current stroke-[2.2]' : 'stroke-[1.9]'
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
            className={`relative z-10 h-full min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF] ${
              activeNav === 'subscriptions'
                ? 'text-[#145CF0] dark:text-white'
                : 'text-[#283B5E] dark:text-white/75 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            <Tv
              className={`w-[23px] h-[23px] transition-transform duration-200 ${
                activeNav === 'subscriptions' ? 'scale-105 stroke-[2.4]' : 'stroke-[1.9]'
              }`}
            />
          </button>

          {/* Slot 2: Center '+' Paste Link Liquid Glass Orb */}
          <div className="relative z-10 h-full flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenAdd}
              aria-label="Dán đường dẫn YouTube"
              title="Dán đường dẫn YouTube"
              className="liquid-glass-orb w-[42px] h-[42px] rounded-full text-[#0B162C] dark:text-white flex items-center justify-center active:scale-88 hover:scale-105 transition-transform duration-200 ease-spring-bounce focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF]"
            >
              <Plus className="w-[21px] h-[21px] stroke-[2.4]" />
            </button>
          </div>

          {/* Slot 3: Trình duyệt */}
          <button
            type="button"
            onClick={() => onSelectNav('web')}
            aria-label="Trình duyệt"
            title="Trình duyệt"
            aria-current={activeNav === 'web' ? 'page' : undefined}
            className={`relative z-10 h-full min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF] ${
              activeNav === 'web'
                ? 'text-[#145CF0] dark:text-white'
                : 'text-[#283B5E] dark:text-white/75 hover:text-[#0B162C] dark:hover:text-white'
            }`}
          >
            <Globe
              className={`w-[23px] h-[23px] transition-transform duration-200 ${
                activeNav === 'web' ? 'scale-105 stroke-[2.4]' : 'stroke-[1.9]'
              }`}
            />
          </button>

          {/* Slot 4: Bạn (Circular Cobalt 'N' Avatar matching iOS video profile tab) */}
          <button
            type="button"
            onClick={() => onSelectNav('you')}
            aria-label="Bạn"
            title="Bạn"
            aria-current={activeNav === 'you' ? 'page' : undefined}
            className="relative z-10 h-full min-h-[44px] rounded-full flex items-center justify-center transition-transform duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#339BFF]"
          >
            <span
              className={`w-[28px] h-[28px] rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white font-display font-bold text-xs flex items-center justify-center transition-all duration-200 ${
                activeNav === 'you'
                  ? 'ring-2 ring-white dark:ring-white/95 scale-105 shadow-[0_0_14px_rgba(56,212,255,0.68)]'
                  : 'ring-1 ring-white/50 opacity-92'
              }`}
            >
              N
            </span>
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
}) => {
  return (
    <aside
      aria-label="Thanh điều hướng bên trái"
      className="hidden lg:flex flex-col items-center w-[88px] shrink-0 sticky top-0 h-screen py-5 px-2 bg-[#FAFDFF]/90 dark:bg-[#10131B]/90 backdrop-blur-xl border-r border-[#B3CFF5]/60 dark:border-[#2D3A54]/50 z-30"
    >
      <button
        type="button"
        onClick={() => onSelectNav('home')}
        aria-label="Trang chủ NonePlay"
        className="mb-6 active:scale-95 transition-transform"
      >
        <BrandMark className="w-11 h-11" />
      </button>

      <div className="flex flex-col items-center gap-3 w-full flex-1">
        {DESKTOP_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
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
                <Icon className="w-5 h-5" />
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
