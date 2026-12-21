import React, { useEffect, useId, useState } from 'react';
import type { GoogleUserProfile } from '../lib/googleAuth';

/**
 * Exact 3D Isometric Frosted Sapphire Glass brand mark ported from NonePlayGlassLogo
 * in app/src/main/java/com/example/ui/components/GlassConceptIcons.kt.
 * Automatically transitions to the signed-in user's avatar logo when authenticated.
 */
export const BrandMark: React.FC<{
  className?: string;
  user?: GoogleUserProfile | null;
}> = ({ className = 'w-9 h-9', user = null }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bevelId = `npbevel${uid}`;
  const plateId = `npplate${uid}`;
  const rimId = `nprim${uid}`;
  const playId = `npplay${uid}`;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [user?.photoURL]);

  if (user) {
    const initial =
      (user.displayName || user.email || 'U').trim().charAt(0).toUpperCase() || 'U';
    return (
      <div
        className={`liquid-glass-orb relative shrink-0 rounded-[28%] p-[2px] flex items-center justify-center overflow-hidden ring-1 ring-white/55 shadow-[0_4px_14px_rgba(22,101,248,0.35)] ${className}`}
        aria-hidden="true"
      >
        {user.photoURL && !imgError ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Logo người dùng'}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover rounded-[24%]"
          />
        ) : (
          <span className="w-full h-full rounded-[24%] bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white font-display font-bold text-[13px] flex items-center justify-center">
            {initial}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`liquid-glass-orb relative shrink-0 rounded-[28%] p-1 flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        width="100%"
        height="100%"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block shrink-0"
      >
        <defs>
          <linearGradient id={bevelId} x1="60" y1="0" x2="14" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#339BFF" />
            <stop offset="50%" stopColor="#1665F8" />
            <stop offset="100%" stopColor="#0A39D6" />
          </linearGradient>
          <linearGradient id={plateId} x1="32" y1="12" x2="86" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#BCE2FF" stopOpacity="0.96" />
            <stop offset="55%" stopColor="#7DC4FF" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#5FA8FA" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id={rimId} x1="28" y1="14" x2="86" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#AAD6FF" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id={playId} x1="72" y1="44" x2="46" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#339BFF" />
            <stop offset="50%" stopColor="#1665F8" />
            <stop offset="100%" stopColor="#0A39D6" />
          </linearGradient>
        </defs>

        {/* 1. Back 3D Deep Royal Cobalt Bevel */}
        <path
          d="M14 34 Q14 23 24 18 L59 5 Q69 1 76 9 L84 16 L35 87 L23 84 Q14 79 14 68 Z"
          fill={`url(#${bevelId})`}
        />

        {/* 2. Front Translucent Frosted Glacial Sky-Blue Glass Plate */}
        <path
          d="M29 37 Q29 27 38 23 L74 10 Q86 6 86 20 L86 63 Q86 74 76 79 L40 92 Q29 96 29 82 Z"
          fill={`url(#${plateId})`}
          stroke={`url(#${rimId})`}
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 3. Vivid Royal Cobalt Play Triangle framed with Frosted Ice-White Edge */}
        <path
          d="M48 38 L73 46 L48 71 Z"
          fill={`url(#${playId})`}
          stroke="#FFFFFF"
          strokeOpacity="0.9"
          strokeWidth="7.5"
          strokeLinejoin="round"
          paintOrder="stroke fill"
        />
      </svg>
    </div>
  );
};

interface GlassIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

/**
 * 3D Frosted Sapphire Glass Squircle Icon Button mirroring GlassIconButton in GlassConceptIcons.kt.
 */
export const GlassIconButton: React.FC<GlassIconButtonProps> = ({
  selected = false,
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const dim =
    size === 'sm'
      ? 'w-9 h-9 rounded-full'
      : size === 'lg'
        ? 'w-12 h-12 rounded-full'
        : 'w-10 h-10 rounded-full';

  return (
    <button
      type="button"
      {...props}
      className={`relative inline-flex items-center justify-center shrink-0 transition-all duration-150 active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B95FF] ${dim} ${
        selected
          ? 'bg-gradient-to-br from-[#339BFF]/95 via-[#1665F8]/95 to-[#0A39D6]/95 text-white border border-white/55 shadow-[inset_0_1px_0.6px_rgba(255,255,255,0.6),0_4px_14px_rgba(22,101,248,0.42)] backdrop-blur-md'
          : 'liquid-glass-orb text-[#145CF0] dark:text-white/90 hover:brightness-110'
      } ${className}`}
    >
      {children}
    </button>
  );
};
