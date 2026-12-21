import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';

interface ChannelAvatarProps {
  channelName: string;
  avatarUrl: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  loading?: boolean;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

function isProxyableYouTubeImage(url: string): boolean {
  return /^https:\/\/(?:yt3\.googleusercontent\.com|yt3\.ggpht\.com|i\.ytimg\.com|i9\.ytimg\.com)\//i.test(
    url.trim()
  );
}

/**
 * Circular real YouTube channel avatar matching ChannelAvatar in Android VideoCards.kt
 * Uses same-origin server proxy first (prevents iframe/adblock/CORS failures on yt3),
 * falls back to direct yt3 URL, then frosted cobalt monogram fallback.
 */
export const ChannelAvatar: React.FC<ChannelAvatarProps> = ({
  channelName,
  avatarUrl,
  size = 'md',
  loading = false,
}) => {
  const normalizedUrl = avatarUrl?.trim() || null;
  const prevUrlRef = useRef<string | null>(normalizedUrl);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [stage, setStage] = useState<0 | 1 | 2>(normalizedUrl ? 0 : 2);
  const [loaded, setLoaded] = useState(false);

  // Only reset loading/stage when avatarUrl genuinely changes (never clobber initial cached load!)
  useEffect(() => {
    if (prevUrlRef.current === normalizedUrl) return;
    prevUrlRef.current = normalizedUrl;
    if (normalizedUrl) {
      setStage(0);
      setLoaded(false);
    } else {
      setStage(2);
      setLoaded(false);
    }
  }, [normalizedUrl]);

  const activeSrc = (() => {
    if (!normalizedUrl || stage >= 2) return null;
    if (normalizedUrl.startsWith('/api/youtube/avatar-proxy')) {
      return stage === 0 ? normalizedUrl : null;
    }
    if (isProxyableYouTubeImage(normalizedUrl)) {
      return stage === 0
        ? `/api/youtube/avatar-proxy?url=${encodeURIComponent(normalizedUrl)}`
        : normalizedUrl;
    }
    return stage === 0 ? normalizedUrl : null;
  })();

  // Synchronously handle already-cached browser images where onLoad may not re-fire
  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [activeSrc]);

  const initial = (channelName.trim().charAt(0) || 'N').toUpperCase();

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden border border-[#BCE2FF]/45 bg-gradient-to-br from-[#339BFF]/35 to-[#1665F8]/25 flex items-center justify-center select-none ${SIZE_CLASSES[size]}`}
    >
      <span
        className={`font-display font-bold text-[#145CF0] dark:text-[#9AD4FF] ${
          loading && !loaded ? 'animate-pulse' : ''
        }`}
      >
        {initial}
      </span>

      {activeSrc && stage < 2 && (
        <img
          ref={imgRef}
          key={activeSrc}
          src={activeSrc}
          alt={`Ảnh đại diện kênh ${channelName}`}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false);
            setStage((prev) => (prev === 0 ? 1 : 2));
          }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};
